import sqlite3
import unittest
from unittest.mock import Mock,patch
import telegram_admin as tg

class BotTests(unittest.TestCase):
    def setUp(self):
        self.item=dict(profile='a'*64,job='1234567890123-abcd',lang='ru',count=40)
        self.bot=Mock(return_value={'message_id':17})
        self.submit=Mock()
        self.api=patch.object(tg.ryadom,'call',return_value=[self.item]).start()
        self.addCleanup(patch.stopall)
        db=sqlite3.connect(':memory:')
        self.addCleanup(db.close)
        self.b=tg.Bridge(self.bot,42,db,self.submit)
        self.b.sync()
        self.data=self.bot.call_args.kwargs['reply_markup']['inline_keyboard'][0][0]['callback_data']
        self.api.reset_mock()
        self.bot.reset_mock()
    def press(self,user=42,chat=42,kind='private',msg=17,data=None):
        self.b.handle({'callback_query':{'id':1,'data':data or self.data,
            'from':{'id':user,'is_bot':False},
            'message':{'chat':{'id':chat,'type':kind},'message_id':msg}}})
    def test_owner_only_once(self):
        self.press(user=43)
        self.press(user=43,chat=43)
        self.press(kind='group')
        self.press(msg=2)
        self.press(data=self.data+'x')
        self.press(data='delete:x')
        self.api.assert_not_called()
        self.submit.assert_not_called()
        self.press()
        self.press()
        self.api.assert_called_once_with('owner','approve',self.item)
        self.submit.assert_called_once()
    def test_reject(self):
        self.press(data=self.data.replace('approve:','reject:'))
        self.api.assert_called_once_with('owner','reject',self.item)
        self.submit.assert_not_called()
    def test_stale(self):
        self.api.side_effect=RuntimeError('conflict')
        with self.assertRaises(RuntimeError): self.press()
        self.submit.assert_not_called()
    def test_dedup(self):
        self.b.sync()
        self.bot.assert_not_called()
    def test_pairing(self):
        message={'text':'/start xyz','chat':{'type':'private','id':42},'from':{'id':42,'is_bot':False}}
        self.assertIsNone(tg.pairing_user(message,'other'))
        self.assertEqual(tg.pairing_user(message,'xyz')['id'],42)
        message['chat']['type']='group'
        self.assertIsNone(tg.pairing_user(message,'xyz'))
    def test_no_token_in_error(self):
        secret='1234567:'+'a'*35
        bot=tg.Bot(secret)
        bot.http.post=Mock(side_effect=tg.requests.ConnectionError(secret))
        with self.assertRaises(tg.TelegramError) as err: bot('getMe')
        self.assertNotIn(secret,str(err.exception))

if __name__=='__main__': unittest.main()
