# Ryadom

A multilingual speech assistant built around in-browser Whisper Tiny, with optional encrypted speech features and owner-approved personal models.

## Language selection

On first visit the country function returns only a country code from Netlify request metadata. Browser preferences help resolve multilingual regions and unsupported countries. The user confirms a choice, saved as language in localStorage. The header opens the selector. A direct link such as /?lang=en or /?lang=ru starts with that language. Training data is filtered by language. Older examples without a language tag are Russian. The 200 phrase cap applies to the whole profile.

public/packs.js contains 102 interface entries and 100 practice phrases per locale. The additional translations were drafted with M2M100 and partially edited. Native review is still needed. The hosted app never calls a translation API. Speech recognition and playback use the selected language. No translation between languages is performed.

## Try it
1. Open Мой профиль and choose a unique username and create a private profile. Store the generated secret in a password manager. Anyone with this key can decrypt, change or remove the profile. There is no key recovery. Remembering a key stores it in localStorage on that device.
2. In Обучение select an everyday phrase or type a custom one. Tap Начать запись and Стоп. Correct the caption before pressing Запомнить пример. Repeat as speech changes.
3. In Разговор record a short utterance. Personal suggestions appear independently of Whisper. Edit or choose a suggestion and press Озвучить to speak with a local system voice in the selected language. The editable text can be shown if a voice is unavailable. Use Запомнить пример only if the caption matches the recording.
4. Sign in with the same key on a second device. Use Обновить профиль before making changes if another device was used. A stale write is refused. Refresh and retry a failed save before leaving.
5. Все фразы → × forgets one phrase's examples. Мой профиль → Удалить профиль и примеры deletes the cloud object plus the encrypted Whisper features, requests, transcripts and adapters. Sign out of other devices to clear remembered keys and their in-memory copies.

## Design and limits
- 30-second input limit. Multilingual Whisper Tiny q8 via Transformers.js 3.8.1 and ONNX Runtime Web. The roughly 65 MB first download comes from this site. Model files from Xenova/whisper-tiny. Local speech synthesis depends on installed voices.
- Raw microphone samples stay in browser memory. A 12-coefficient cepstral representation with up to 80 frames is retained for each confirmed example. Treat these features as sensitive. The per-profile classifier uses six temporal bins and fits a weighted softmax layer on each update. Its logits adjust dynamic time warping rankings. Up to 200 phrases and three recent examples each. The browser Whisper weights are fixed. Suggestions can include poor matches. No background learning from guesses.
- Browser AES-GCM encryption with a random IV. The random 160-bit recovery code derives separate authentication and encryption values. The function hashes the bearer value to address an opaque object in Netlify Blobs. Conditional writes use the profile revision. Hosting still sees IP, request times and sizes. The application origin and device must be trusted. No automatic caregiver access. Personal Whisper inputs use separate encryption as described below.
- Experimental. Not validated for ALS speech, emergency use or clinical deployment. Before wider release evaluate accessibility, accuracy across speakers and devices, key management, privacy obligations, abuse controls and resource limits.

## Development
Use Node 22 or later. Run these commands from the repository root.

```sh
npm ci
npm run setup
npm test
python3 -m http.server 8000 --bind 127.0.0.1 --directory public
```

Open http://localhost:8000/?lang=en for temporary mode. Setup downloads about 65 MB of pinned stock Whisper Tiny and Transformers.js browser assets, checks SHA-256 digests and creates an empty training key module. The app serves these assets locally. The repository excludes personal models, recordings and credentials.

Profiles require Netlify Functions and Blobs. Deploy public and netlify/functions together using netlify.toml. Set RYADOM_HOST in the production functions environment to the canonical hostname without a scheme. Other hosts use sandbox storage. Use isolated test sites with synthetic data. Personal model uploads stay hidden until a training public key is provisioned.

## Usernames and access

A username is a public-style label, never a credential. New profiles require 3–24 letters, numbers, underscores or hyphens, starting with a letter or number. The server normalizes Unicode and case. A conditional insert reserves each name for one profile across all languages. Existing unnamed profiles can claim a name using their existing private key. The server sees the username and stores it in profile metadata. Do not put personal information in it. A hashed reservation remains after deletion so another person cannot reuse the handle. Saving a key on a shared browser could let the next user access the profile. A new device requires the private key.

## Optional Personal Whisper features

Sign into a profile and opt in under Personal Whisper separately for each browser, profile and language. For every stopped recording, the browser computes an 80 × 3000 Whisper log-mel spectrogram from 16 kHz mono samples. It encrypts these features before queuing them locally or uploading. The website has no audio playback, recovery or export path for microphone recordings. The Speak button synthesizes text. A failed transfer stays encrypted in IndexedDB and retries on reconnect or login with the same profile or via Retry. Wait for the saved indicator before closing the page. Unchecking the box pauses further uploads. It does not erase the archive.

Each input and confirmed training label uses an independent AES-256-GCM key wrapped with RSA-OAEP SHA-256 for the training Mac. The browser binds the ciphertext to the profile, language, clip and data type. Test answers are encrypted using a random reply key retained in memory in the recording tab and sent inside the encrypted input. A user profile key grants no feature download access. Approvers receive clip identifiers. Only a separate worker credential can retrieve sealed inputs during approved training or queued inference. No client can read the original waveform from the server because the official client never sends it.

Treat spectrograms as sensitive. They may allow approximate speech reconstruction. Anyone controlling the training Mac and its Keychain, or able to modify the delivered app, remains in the trust boundary. The operator must protect both the account and deployed code. Private keys are local to the Mac. The hosting provider can see metadata and trained adapters. Never treat this processing as anonymous. The upload endpoint checks envelope format and length. It cannot verify the contents of arbitrary data supplied by a modified client. The archive is separate from quick suggestions. Forgetting a quick phrase does not purge the archive. Delete the profile to erase both, then sign out on other devices. In-flight processing may have already read data. Use this prototype only with informed participants.

1. In Practice read the displayed prompt. Stop, correct the text and click Save example. Encrypted features upload automatically, but only confirmed captions are eligible for training. Check the confirmed count. Request Train freezes that list for the current language.
2. On the owner's Mac open worker/Review.command. Select the numbered request by profile identifier and language, then type APPROVE to train locally or REJECT to decline. The console uses a separate owner credential. The browser and the inference worker cannot approve. No paid GPU API is configured. Hosting and bandwidth usage still apply.
3. Keep the console open after training. On the site refresh the model status and select Test to speak freely. To resume transcription later open worker/Test.command. Stop with Ctrl+C. This worker polls every six seconds while open, so close it outside test sessions. An offline worker cannot answer the browser timeout. Talk always uses the unchanged in-browser model. Test is experimental and may return incorrect or offensive guesses. Check every transcript.
4. Approval runs five epochs of rank-8 Whisper Tiny LoRA on encoder and decoder attention for the approved snapshot. It starts from pretrained Tiny each time. This is training, not a held-out evaluation. A previous successful adapter remains available while a new one is pending.

## Optional operator setup on macOS

Use a separate macOS account for each deployment. Protect the login keychain and the local configuration directory. Create a Python 3.12 virtual environment and provision your own keys before deploying personal training.

```sh
python3.12 -m venv .venv
.venv/bin/pip install -r worker/requirements.txt
.venv/bin/python -B -m unittest discover -s worker
.venv/bin/python worker/feature_keys.py
```

The last command generates a private key in macOS Keychain and exports its public key into the ignored public/training-key.js file. Deploy from this prepared checkout or supply that public module separately in your build. A fresh clone has no access to the private key. Losing it makes encrypted training data unreadable.

1. Create a private directory at ~/.config/ryadom-local with mode 700. In that directory put the trusted HTTPS origin of your deployment in a file named site. The worker sends credentials to that origin.
2. Generate two independent random 32-byte values as lowercase hexadecimal strings. Save them in files named owner and worker with mode 600 in that directory. Never commit these files.
3. Set RYADOM_OWNER_HASH and RYADOM_WORKER_HASH in the production functions environment to the lowercase SHA-256 digests of the corresponding trimmed hex strings. These are verifiers. Do not enter raw credentials. Redeploy after configuration.
4. Save an unmodified multilingual openai/whisper-tiny Transformers checkpoint, including the tokenizer and safetensors weights, at ~/.config/ryadom-local/whisper-tiny. The worker loads this model offline. The browser ONNX model is separate.
5. Run worker/Review.command for manual approval. Keep the Mac connected during training and testing. Open worker/Test.command to resume inference after restarting.

## Telegram approvals on the Mac

The private bridge polls the existing owner queue and Telegram. It does not expose a webhook, open a public port, or give Telegram the app's owner credential. The additional Python dependency in the local environment is keyring==25.7.0. Use a dedicated bot without a webhook or another polling process.

1. Create a bot with /newbot in the verified @BotFather chat. Keep its token private.
2. Open worker/Telegram Setup.command in Terminal. Wait for the hidden token prompt. Paste the token once and press Return. Never paste it into a shell command, a message or the repository.
3. Check the bot username shown by Terminal. Send the one-time /start command to that bot in a private chat within ten minutes. Verify the Telegram username and numeric ID displayed locally before entering PAIR. Keychain stores the token and paired ID under Ryadom local Telegram. The bridge sends a connection message and begins checking requests.
4. Keep that Terminal open with the Mac awake and connected. After quitting or restarting, open worker/Telegram.command to reconnect using Keychain. Use /status to check connectivity and /pending to refresh the buttons. Reissuing pending requests invalidates the previous buttons.
5. The alert includes a shortened profile reference, language, clip count and training settings. Approve starts the existing five-epoch local Tiny job. Reject closes the request. The server records only the first decision. Multiple approvals run sequentially. Leave the bridge open until completion. After successful training it also serves Test. To test a prior model after restarting, open worker/Test.command.
6. Stop the bridge with Ctrl+C before changing accounts. To replace a compromised token revoke it with BotFather, then run setup again with the new token. To remove the pairing delete the Ryadom local Telegram item from Keychain Access. Protect the Mac account and Telegram session as both have approval authority.

Only request metadata and status messages go to Telegram. No recordings, transcripts, model data or profile keys are sent to the bot. The SQLite database under ~/.config/ryadom-local keeps notification identifiers and outstanding completion messages. When the Mac is offline, requests stay in the backend queue. Ask for /pending after reconnecting if needed.
