"""Private Telegram bridge. No public webhook or Telegram credentials on Netlify."""
import fcntl
import getpass
import hashlib
import json
import logging
import os
import re
import secrets
import sqlite3
import sys
import threading
import time
import warnings
from concurrent.futures import ThreadPoolExecutor

import requests
import ryadom

SERVICE = 'Ryadom Telegram'
ACCOUNT = 'training-admin'
ROOT = ryadom.HOME / '.config/ryadom'
SITE = 'https://ryadom-voice-pilot.netlify.app'
TOKEN = re.compile(r'[1-9][0-9]{4,19}:[A-Za-z0-9_-]{25,100}')
logging.getLogger('urllib3').disabled = True
logging.getLogger('urllib3.connectionpool').disabled = True


class TelegramError(Exception):
    pass


class Bot:
    def __init__(self, token):
        if not TOKEN.fullmatch(token):
            raise TelegramError('Invalid token format. Copy the full token from BotFather.')
        self._url = 'https://api.telegram.org/bot' + token + '/'
        self.http = requests.Session()
        self.http.trust_env = False

    def __call__(self, method, **fields):
        # Never log a request URL or propagate a requests exception containing it.
        try:
            res = self.http.post(self._url + method, json=fields, allow_redirects=False,
                                 timeout=(8, 15 + fields.get('timeout', 0)))
            if res.status_code == 200:
                return res.json()['result']
            code = res.status_code
        except (requests.RequestException, ValueError, KeyError):
            raise TelegramError('Could not reach Telegram. Check your connection.') from None
        if code == 409:
            raise TelegramError('Another listener is connected. Stop it and try again.')
        raise TelegramError(f'Telegram returned HTTP {code}.') from None

    def updates(self, offset, timeout=15):
        return self('getUpdates', offset=offset, timeout=timeout,
                    allowed_updates=['message', 'callback_query'])


def private(message, sender):
    chat = message.get('chat', {})
    return (chat.get('type') == 'private' and not sender.get('is_bot', True)
            and chat.get('id') == sender.get('id') and isinstance(chat.get('id'), int)
            and chat['id'] > 0)


def pairing_user(message, code):
    sender = message.get('from', {})
    if private(message, sender) and message.get('text', '').strip() == '/start ' + code:
        return sender
    return None


def setup(ring):
    if not sys.stdin.isatty():
        raise TelegramError('Open Telegram Setup.command directly in Terminal.')
    print('Ryadom • Private Telegram setup\nUse a dedicated bot. Input is hidden, including when pasted.')
    with warnings.catch_warnings():
        warnings.simplefilter('error', getpass.GetPassWarning)
        token = getpass.getpass('Paste the BotFather token here and press Return: ').strip()
    bot = Bot(token)
    me = bot('getMe')
    if bot('getWebhookInfo').get('url'):
        raise TelegramError('This bot already has a webhook. Use a separate bot for Ryadom.')
    code = secrets.token_urlsafe(16)
    print(f"\nOpen https://t.me/{me['username']} in Telegram and tap Start.")
    print('Send ONLY this one-time command in your private chat with the bot:')
    print('\n/start ' + code + '\n')
    print('Waiting up to 10 minutes. Never send the bot token in a message.')
    end, offset = time.monotonic() + 600, 0
    while time.monotonic() < end:
        for update in bot.updates(offset):
            offset = update['update_id'] + 1
            user = pairing_user(update.get('message', {}), code)
            if not user:
                continue
            name = user.get('username') or user.get('first_name', '')
            print('Telegram account:', ascii(name), '• ID', user['id'])
            if input('If this is you, type PAIR and press Return: ').strip() != 'PAIR':
                raise TelegramError('Cancelled. No settings changed.')
            value = json.dumps({'token':token, 'user':user['id'], 'bot':me['id']})
            ring.set_password(SERVICE, ACCOUNT, value)
            if ring.get_password(SERVICE, ACCOUNT) != value:
                raise TelegramError('Could not verify the Keychain entry.')
            print('Saved in macOS Keychain. Starting notifications.')
            return json.loads(value)
    raise TelegramError('Pairing expired. Run setup again.')


def ticket(item):
    identity = [item[k] for k in ('profile','lang','job','count')]
    return hashlib.sha256(json.dumps(identity).encode()).hexdigest()


def describe(item):
    kind = 'fine-tuning' if item.get('update') else 'confirmed'
    return (f"Ryadom · {item['profile'][:12]} · {item['lang'].upper()}\n"
            f"{item['count']} {kind} clips · Whisper Tiny · 5 epochs\n"
            "Local Mac · no paid GPU")


class Bridge:
    def __init__(self, bot, user, db, submit):
        self.bot, self.user, self.db, self.submit = bot, user, db, submit
        self.pending = {}
        self.db.execute('CREATE TABLE IF NOT EXISTS sent (ticket TEXT PRIMARY KEY, nonce TEXT, message INTEGER)')
        self.db.execute('CREATE TABLE IF NOT EXISTS notices (id INTEGER PRIMARY KEY, text TEXT)')

    def send(self, text, **kwargs):
        return self.bot('sendMessage', chat_id=self.user, text=text, **kwargs)

    def sync(self):
        for row, text in self.db.execute('SELECT id,text FROM notices').fetchall():
            self.send(text)
            with self.db:
                self.db.execute('DELETE FROM notices WHERE id=?', (row,))
        self.pending = {ticket(i):i for i in ryadom.call('owner','queue')}
        for key, item in self.pending.items():
            if self.db.execute('SELECT 1 FROM sent WHERE ticket=?',(key,)).fetchone():
                continue
            nonce = secrets.token_urlsafe(18)
            buttons = [[{'text':label,'callback_data':op+':'+nonce}
                        for label,op in [('Approve','approve'),('Reject','reject')]]]
            msg = self.send('Training requested\n'+describe(item),
                            reply_markup={'inline_keyboard':buttons})
            with self.db:
                self.db.execute('INSERT INTO sent VALUES (?,?,?)',(key,nonce,msg['message_id']))

    def handle(self, update):
        query = update.get('callback_query')
        if not query:
            msg = update.get('message', {})
            sender = msg.get('from', {})
            if private(msg,sender) and sender['id']==self.user:
                if msg.get('text')=='/status':
                    self.send(f'Ryadom is online. Pending requests: {len(self.pending)}.')
                elif msg.get('text')=='/pending':
                    with self.db:
                        self.db.executemany('DELETE FROM sent WHERE ticket=?',[(k,) for k in self.pending])
                    self.sync()
                    if not self.pending:
                        self.send('No pending requests.')
            return
        msg, sender = query.get('message',{}), query.get('from',{})
        if not private(msg,sender) or sender['id'] != self.user:
            return
        op, _, nonce = query.get('data','').partition(':')
        row = self.db.execute('SELECT ticket FROM sent WHERE message=? AND nonce=?',
                              (msg.get('message_id'), nonce)).fetchone()
        item = self.pending.get(row[0]) if row else None
        valid = item is not None and op in ('approve','reject')
        try:
            self.bot('answerCallbackQuery', callback_query_id=query['id'],
                     text='Checking request…' if valid else 'Expired. Send /pending for current requests.')
        except TelegramError:
            pass  # Telegram may expire a callback acknowledgement while the Mac sleeps.
        if not valid:
            return
        # The API atomically records the decision. Never run on a stale or failed approval.
        result = ryadom.call('owner', op, item)
        del self.pending[row[0]]
        if op=='approve':
            self.submit(item,result)
        text = ('Approved · queued on Mac' if op=='approve' else 'Rejected')+'\n'+describe(item)
        try:
            self.bot('editMessageText', chat_id=self.user, message_id=msg['message_id'],
                     text=text,reply_markup={'inline_keyboard':[]})
        except TelegramError:
            self.send(text)


def run(config):
    bot = Bot(config['token'])
    if bot('getMe')['id'] != config['bot']:
        raise TelegramError('Bot identity mismatch. Run setup again.')
    dbfile = ROOT / f"bot-{config['bot']}-{config['user']}.sqlite3"
    db = sqlite3.connect(dbfile)
    pool = ThreadPoolExecutor(max_workers=1)
    listener = None

    def train(item, manifest):
        nonlocal listener
        try:
            ready = ryadom.train(item,manifest)
            text = 'Training complete. Open Talk at '+SITE+'/?lang='+item['lang']
            if not ready:
                text = 'More examples needed. Record more phrases and request training again.'
            elif listener is None:
                listener = threading.Thread(target=ryadom.serve,daemon=True)
                listener.start()
        except Exception as exc:
            print('Training stopped:',type(exc).__name__)
            text = 'Training failed. Check your Mac and request a new run.'
            try:
                ryadom.call('owner','fail',item)
            except Exception:
                text = 'Training interrupted. Check the model status on the website.'
        with sqlite3.connect(dbfile) as writer:
            writer.execute('INSERT INTO notices(text) VALUES (?)',(text+'\n'+describe(item),))

    bridge = Bridge(bot,config['user'],db,lambda i,m:pool.submit(train,i,m))
    offset, next_check = 0, 0
    print('Keep this window open. Ctrl+C stops notifications. Use /pending or /status in Telegram.')
    bridge.send('Ryadom is connected to this Mac. Send /pending for requests or /status to check the connection.')
    while True:
        try:
            if time.monotonic() >= next_check:
                bridge.sync()
                next_check = time.monotonic()+30
            for update in bot.updates(offset):
                offset = update['update_id']+1
                try:
                    bridge.handle(update)
                except Exception:
                    next_check = 0
                    bridge.send('Could not verify the action. Check /pending and the website before retrying.')
        except (TelegramError, requests.RequestException, RuntimeError) as exc:
            print('Connection interrupted. Retrying in 15 seconds.',type(exc).__name__)
            time.sleep(15)


def main():
    from keyring.backends.macOS import Keyring
    os.umask(0o077)
    ROOT.mkdir(mode=0o700,parents=True,exist_ok=True)
    with (ROOT/'bot.lock').open('a') as lock:
        try:
            fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        except BlockingIOError:
            raise TelegramError('A Telegram window is already running. Stop it with Ctrl+C first.')
        ring=Keyring()
        if sys.argv[1:]==['setup']:
            config=setup(ring)
        else:
            saved=ring.get_password(SERVICE,ACCOUNT)
            if not saved:
                raise TelegramError('Open Telegram Setup.command first.')
            config=json.loads(saved)
        run(config)


if __name__=='__main__':
    try:
        main()
    except KeyboardInterrupt:
        print('Stopped.')
    except TelegramError as exc:
        print(exc)
        sys.exit(1)
    except Exception as exc:
        print('Setup or connection failed.',type(exc).__name__,'Check Keychain access and network connectivity.')
        sys.exit(1)
