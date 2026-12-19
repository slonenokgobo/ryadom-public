# Ryadom development plan

Ryadom should feel like a patient friend who wants to understand you. You decide when to speak, when to rest and what gets said aloud. As your speech changes, you can keep teaching Ryadom for as long as it helps.

Our first priority is to help people communicate with less effort. We will measure how often someone can get their intended message across, how long it takes and how much correction they need.

## Starting point

The pilot saves confirmed examples across sessions. A first check is available after five recordings. Later batches depend on the result. Personalized Talk requires two consecutive successful checks using fresh recordings for confirmation. See the [README](README.md) for the current workflow.

In the December 2026 Russian benchmark, Whisper Tiny matched **1 of 12 held-out phrases** exactly after training on 48 recordings for five passes. The Modal CPU job used about $0.021 in compute, including an interrupted attempt. This small, single-speaker experiment gives us a baseline. It cannot predict how well Ryadom will work for another speaker or in a later session.

**Update, December 2026.** On the same speaker's 60 recordings (5-fold), GigaAM v4 CTC with a rank-4 personal adapter picked the right saved phrase for 47 of 60 (Whisper Tiny trained: 20; stock GigaAM: 30). The app now uses GigaAM v4 and is Russian only.

## 1. Find a recognition approach that works

**Weeks 1–2.** Compare multilingual Whisper Tiny, Base, Small and Large v3 Turbo. Evaluate personalized phrase matching separately for familiar expressions, where choosing from a known set may help.

- Obtain permission before reusing the private 60-recording dataset in another cloud experiment. The previous permission covered one benchmark.
- Compare each base model with its personalized version on the same recordings. Keep training and evaluation separate. Record the split, model version, settings and hardware so results are reproducible.
- Report exact phrase matches, word and character errors, and meaning-changing mistakes such as dropping “no,” changing a name or getting a number wrong. Show counts alongside percentages.
- Measure time from pressing Stop to seeing text, including cold starts. Track cost per training run and per recognized utterance, including retries.
- Use new phrases recorded on another day for final confirmation. Repeated comparisons on the original 12 phrases can influence model selection.

**How we’ll choose**
 Choose a candidate only if it reduces correction effort on fresh speech without increasing critical mistakes. Publish a comparison table and document where each approach fails. If none meets that goal, keep personalized recognition experimental.

## 2. Adapt as speech changes

**Weeks 3–4.** Let people confirm or correct a transcript and explicitly choose whether it becomes a learning example. Keep unconfirmed predictions out of training.

- Compare updates trained on recent examples alone with updates that also revisit older examples. Check performance on both recent speech and familiar phrases.
- Keep the last verified model available during updates. Test that a failed update leaves it usable.
- When progress stalls, offer shorter sessions, a different phrase or a break. Repeated practice should remain optional.

**Milestone**
 Demonstrate an update across two separate recording sessions and report what improved, what regressed and which model remained active.

## 3. Make communication available from day one

**Weeks 5–6.** Separate access to basic communication from verification of personalized speech recognition.

| Action | Proposed availability |
| --- | --- |
| Type a message and play it aloud | Immediately |
| Choose, pin and play personal phrases | Immediately |
| Record speech for personalized transcription | After successful verification |

Keep the intended message visible and editable before playback. If recognition is unavailable, preserve the draft and offer typing or saved phrases. Test the first visit, a failed check and a network interruption.

## 4. Make practice feel like companionship

**Weeks 7–8.** Use plain language in the main experience and keep detailed scores available on request. The app listens only when the person starts recording. Explain when an update has actually learned from new examples.

| Moment | Suggested wording |
| --- | --- |
| First saved phrase | “Thank you. I’ve saved your first phrase.” |
| After ten recordings | “Would you like a break? Your progress is saved. I’ll be here when you’re ready.” |
| More practice is needed | “I’m still learning how you speak. We can try another phrase whenever you like.” |
| Speech changes | “We can practice again at your pace. Your familiar phrases are still here.” |

Keep breaks available at any time. Avoid streaks, deadlines, pressure to continue or promises about when someone will be able to speak. Review the wording with speakers of each supported language.

## 5. Explore personal voice preservation

**Months 3–4.** Investigate an optional way to preserve a person’s own speaking voice for future playback. This is separate from recognizing what the person said.

Before collecting voice samples for this purpose, design explicit consent, access controls, secure storage, revocation, deletion and protections against impersonation. Never repurpose practice recordings by default. Keep standard system voices available.

## 6. Improve independence and run a supervised pilot

**Begin accessibility work in weeks 5–8, explore mobile options in months 3–4 and aim for a supervised pilot in months 4–6.**

- Test adjustable controls, one-touch phrases, screen readers, switch control and eye tracking. Make essential saved phrases available offline.
- Design secure account recovery and optional caregiver assistance with separate, revocable permissions. Avoid requiring people to share their private key.
- Compare the mobile web experience with native iOS and Android prototypes before committing to separate apps.
- Invite people with different speech patterns and speech specialists to evaluate everyday tasks over multiple sessions. Record successful messages, corrections, delays, self-reported fatigue and unwanted playback. Let participants pause or withdraw at any time.

**When to expand**
 Expand only when participants can communicate more independently and the team understands the remaining failure modes. Keep the pilot’s limits visible, including that it is unsuitable for emergency use.

The timeline is provisional. Recognition results, accessibility feedback and participant consent will guide the order of work.
