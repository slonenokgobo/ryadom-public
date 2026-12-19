# Ryadom

Russian speech assistance pilot at https://ryadom-voice-pilot.netlify.app/

See the [development plan](PLAN.md) for priorities, evaluation criteria and the proposed pilot timeline.

## Language and speech recognition

The app is Russian only. The page is written in Russian and public/packs.js holds its 102 interface strings and 100 practice phrases. The API refuses any other language. Earlier versions offered 17 languages; examples saved in another language stay in storage until the profile is deleted, but the app no longer shows or trains on them.

Speech recognition is [GigaAM v4](https://github.com/salute-developers/GigaAM) (CTC, 235M parameters, MIT licence, Sber), run on Modal. It replaced Whisper Tiny in December 2026. On one speaker's 60 recordings with ALS (5-fold cross-validation: train on 48, test on the 12 unheard) the closest saved phrase was the right one for 47 of 60 with a personal GigaAM adapter, 30 with stock GigaAM and 20 with a personal Whisper Tiny. Free transcription stays hard: 8 to 12 of the 60 came out exactly right.

## Try it
1. Choose Create profile and enter a unique username. If you have a key, choose Sign in with key instead. Store the generated secret in a password manager. Anyone with this key can decrypt, change or remove the profile. There is no key recovery. Remembering a key stores it in localStorage on that device.
2. Tap Start recording. There is no permission prompt: creating the profile already gave consent to store encrypted examples, so uploads and learning start by themselves unless uploads are paused in the profile. Read the phrase aloud, stop, correct the text and press Save phrase. Until the first model exists, practice is a collecting phase: the app says plainly that it won’t understand the person yet, shows no score, and keeps ordinary recognition’s transcript in a collapsed line. The Your voice card shows the three steps (record, learn, Talk), and Talk stays visible but locked with the reason. The first training run starts after ten confirmed recordings for this profile and language. Return with the same key to continue over several days.
3. Keep saving phrases. Once enough are saved, training starts by itself and can take up to an hour; the Your voice card updates by itself. Follow the remaining count for the next check. When verification succeeds, select Talk to record a message. Check the transcript before pressing Speak. You can also type or choose a saved phrase.
4. Sign in with the same key on a second device. Use **Refresh profile** before making changes if another device was used. A stale write is refused. Refresh and retry a failed save before leaving.
5. **All phrases** → × forgets one phrase's examples. **My profile** → **Delete profile and examples** deletes the cloud object plus the encrypted voice features, requests, transcripts and adapters. Sign out of other devices to clear remembered keys and their in-memory copies.

Practice offers a break after every 10 confirmed examples. The count resets after 10 minutes between saves, reloading the page, switching profiles or switching languages. Take a break hides recording controls until you resume. Breaks do not disable saving or erase examples.

## Design and limits
- Recordings are limited to 30 seconds. Speech synthesis depends on installed local voices. Personal transcription runs on Modal.
- The quick phrase library stores up to 200 phrases and the three most recent examples per phrase. The separate training archive counts every confirmed recording, including repeats.
- Browser AES-GCM encryption with a random IV. The random 160-bit recovery code derives separate authentication and encryption values. The function hashes the bearer value to address an opaque object in Netlify Blobs. Conditional writes use the profile revision. Hosting still sees IP, request times and sizes. The application origin and device must be trusted. No automatic caregiver access. Personal Whisper inputs use separate encryption as described below.
- Experimental. Not validated for ALS speech, emergency use or clinical deployment. Before wider release evaluate accessibility, accuracy across speakers and devices, key management, privacy obligations, abuse controls and resource limits.

## Development
Use Node 22 or later. Run these commands from the repository root.

```sh
npm ci
npm run setup
node --test
```

`npm run setup` only writes an empty `public/training-key.js` when there is none: the browser downloads no model. The public directory can then be served over localhost to preview onboarding. Cloud tests require Netlify Functions and Blobs. Use an isolated test site or unique disposable test profiles.

Every push to `main` on GitHub is tested and deployed to production by `.github/workflows/deploy.yml`. Changes from other people arrive as pull requests that need an approval before merging.

## Usernames and access

A username is a public-style label, never a credential. New profiles require 3–24 letters, numbers, underscores or hyphens, starting with a letter or number. The server normalizes Unicode and case. A conditional insert reserves each name for one profile across all languages. Existing unnamed profiles can claim a name using their existing private key. The server sees the username and stores it in profile metadata. Do not put personal information in it. A hashed reservation remains after deletion so another person cannot reuse the handle. Saving a key on a shared browser could let the next user access the profile. A new device requires the private key.

## Personal speech training

Sign into a profile and authorize uploads on first use separately for each browser, profile and language. For every valid recording, the browser computes GigaAM's log-mel features from 16 kHz mono samples (public/features.js: 64 HTK bands, 20 ms window, 10 ms hop, up to 30 seconds). It encrypts these features before queuing them locally or uploading. Each take is recognised on Modal by stock GigaAM, the ordinary recognition shown beside the person's own model, and by the personal model once there is one; one encrypted reply carries both. Clips saved before the switch hold 80 × 3000 Whisper log-mel features; the worker converts them to GigaAM's features (worker/voice_features.py), so nobody records again. On the 60-recording test a model trained on converted clips did as well on real GigaAM features as one trained on real features. Runs from the Whisper era are ignored: the next run learns from every saved phrase. Training and recognition never receive audio. The website has no recovery or export path for microphone recordings. The Speak button synthesizes text. A failed transfer stays encrypted in IndexedDB and retries on reconnect or login with the same profile or via Retry. Wait for the saved indicator before closing the page. Pause saving stops further uploads. It does not erase the archive.

### Recording history

When a phrase is saved, the browser trims the silence around it and encodes it as 16 kHz 16-bit WAV. It then encrypts the WAV with AES-256-GCM, using a key derived from the private profile key (`voice-v1-audio`). The language and recording id are bound as additional data. Netlify stores only the ciphertext under `recordings/` (`op=keep`), returns it to the same profile (`op=play`), and deletes it on `op=forget` or profile deletion. Owner, worker and trainer keys cannot reach it, and Modal never receives it.

Each saved phrase keeps all of its recordings, newest first, in the encrypted profile (`history`). Repeating a phrase adds a recording and never replaces an earlier one. Each entry stores:

- speaking time: the seconds from first to last sound
- pauses: the share of that time spent in silences of 200 ms or more
- loudness: the average level of the sounding frames in dBFS
- sound difference: the DTW distance between this recording's cepstral fingerprint and the first recording's

The history dialog (*Earlier recordings* in practice, or *History* in the phrase list) plays any recording and compares the latest with the first. It flags speech that is at least 15% slower or faster, pauses up by at least 10 points, and a level down by at least 6 dB. The microphone, the room and the distance change these numbers too, so they show a trend over time, not a diagnosis. Deleting a phrase deletes its recordings.

Each input and confirmed training label uses an independent AES-256-GCM key wrapped with RSA-OAEP SHA-256 for the Modal workers. The browser binds the ciphertext to the profile, language, clip and data type. Talk answers are encrypted using a random reply key retained in memory in the recording tab and sent inside the encrypted input. A user profile key grants no feature download access. Reviewers see the profile reference, language and count. Only a separate worker credential can retrieve sealed inputs during approved training or queued inference. No client can read the original waveform from the server because the official client never sends it.

Treat spectrograms as sensitive. They may allow approximate speech reconstruction. Modal decrypts voice data and labels in the compute container. Protect access to the Modal workspace, the original key backup, and the deployed app. The operator must protect both the account and deployed code. The decryption key is stored in Modal Secrets. A recovery copy remains in the original Keychain. The hosting provider can see metadata and trained adapters. Never treat this processing as anonymous. The upload endpoint checks envelope format and length. It cannot verify the contents of arbitrary data supplied by a modified client. The archive is separate from the quick phrase library. Forgetting a quick phrase does not purge the archive. Delete the profile to erase both, then sign out on other devices. In-flight processing may have already read data. Use this prototype only with informed participants.

1. In Practice read the displayed prompt. Stop, correct the text and click Save phrase. Encrypted features upload automatically, but only confirmed captions are eligible for training. Check the confirmed count. Requesting a check freezes that list for the current language.
2. In production, training starts by itself as soon as enough phrases are saved (a Try again button appears after an error). Each request starts billable Modal compute; the recording minimums below bound how often that can happen, and one job runs at a time. The review page (/review.html, owner key) approves requests only on preview sites, which use the local worker protocol.
3. The first run waits for 10 examples and trains at once. (Earlier, 5–9 examples ran a check of the original Whisper Tiny without training; a profile with only such a check trains on all its saved recordings once it has 10.) Later confirmation checks with fewer than 10 fresh examples evaluate without training. With 10 or more the worker reserves 20% rounded up, at least five and at most the number of fresh recordings, from the front of the sorted random UUIDs. The rest train a rank-8 LoRA adapter for five epochs. At the first such check it also scores five training clips before optimization as a baseline. No held-out clip enters that training run. Repeated phrases may occur in both sets.
4. The worker uses Talk decoding settings. A pass requires at least 80% exact phrase matches after normalization. A change to a tracked Russian negation blocks the pass. This simple word list cannot detect every meaning change. Word accuracy is a separate diagnostic, calculated as 100 × (1 − word error rate), floored at zero and rounded. The first pass freezes a candidate. A second pass on at least five fresh recordings with the same weights unlocks Talk. The previous verified model stays active throughout updates.
5. After a failed check, save 5 fresh recordings for scores of at least 60%, 10 for 40% to below 60%, or 15 below 40%. The next training run reuses the accumulated examples since the last verified model and reserves only fresh recordings for verification. A failed repeat with no increase in exact accuracy triggers a review reminder. Optional updates start with 10 new recordings and a lower learning rate. Examples saved after a snapshot count toward the next batch.
6. Talk opens once any adapter has been trained, even one that did not pass verification. A failed run keeps its adapter. Talk uses the best-scoring kept adapter (exact matches, then word accuracy), not the newest, so a later run on poor data cannot replace a better one. Each saved label records where its text came from: Practice (the prompt the person read), a Talk phrase the person tapped or edited, or Talk text saved exactly as offered. Text saved as offered is never used for training. Tapped Talk phrases train but never test: every check is graded only on phrases whose text the person read or typed, and a run waits until at least five of those are new. Older labels without a source count as Practice. The Your voice card has a Learning history with every run: when it started and finished, how many phrases it learned from and was tested on, its scores, and which model Talk uses. The app ranks the person's saved phrases (or, below 20 saved phrases, the language's practice list too) by character edit distance to the transcript and offers the three closest as buttons; one tap speaks it. A run from before adapters were kept is retrained once on the recordings already saved, with no new recordings needed. Talk sends a recording when you press Stop. Netlify creates a one-time dispatch ticket. A Modal web function redeems it and starts the recognition worker, which loads the verified adapter, decrypts the input in memory and returns an encrypted transcript via Netlify. The browser checks for a reply every two seconds for up to three minutes. A cold start may take longer than a subsequent request.

## Production deployment

Netlify serves the app and stores encrypted features, labels, requests, adapters and encrypted replies. Only the canonical hostname can invoke production compute. Preview hosts use sandbox storage and the local worker protocol. Older pending requests must be resubmitted. Existing verified adapters and archived examples stay in place.

Modal runs the ryadom-voice app defined in worker/modal_app.py. Modal and Netlify require no always-on local process. Deploy the Modal app first using the Modal CLI from the repository root. It bakes in the GigaAM v4 CTC checkpoint from GIGAAM_CKPT (default ~/.cache/gigaam/v4_ctc.ckpt, which `gigaam.load_model('v4_ctc')` downloads and checks). Training selects an NVIDIA T4; set RYADOM_COMPUTE=cpu for CPU training. Recognition runs on 4 CPUs and stays warm for five minutes, because practice sends every take. The personal adapter is rank-4 LoRA on the encoder's linear layers plus both CTC heads, about 3.2 MB in float16. Run the deployed check function and compare its public key fingerprint against public/training-key.js before switching traffic. Keep netlify/lib/modal.mjs pointed at the exact deployed dispatch endpoint. Deploy public and netlify/functions together. Verify the review, training and Talk flows using a disposable profile.

The four named Modal secrets are ryadom-dispatcher (RYADOM_DISPATCHER), ryadom-worker (RYADOM_WORKER), ryadom-trainer (RYADOM_TRAINER) and ryadom-decryption (RYADOM_DECRYPTION). The first three are random 32-byte hex strings. Their SHA-256 verifiers in netlify/lib/site.mjs correspond to dispatcher, cloudWorker and trainer. The decryption secret is the base64 PKCS8 DER key matching the existing public key. Preserve its backup. Replacing it without migrating archived ciphertext makes earlier recordings unusable. Never print keys or put them in the web root, repository or logs.

Training runs one job at a time. Recognition can use three containers. Both scale to zero. Monitor usage and logs in the Modal dashboard. For local checks run node --test and python -B -m unittest discover -s worker with the worker dependencies installed.
