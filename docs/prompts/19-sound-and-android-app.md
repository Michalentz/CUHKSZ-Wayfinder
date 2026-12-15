# Prompt 19: sound for the demo video, and an Android app to download (2026-12-15)

Before this, on 2026-12-14, the owner asked the AI for a short demo video of the app for their portfolio (verbatim):

> could you produce a short demo of the web so i can put it in my product showcase for my portfolio?

and then (verbatim):

> can you crunch it down to 10-15 seconds?

The AI recorded the real app frame by frame and edited it into a 13-second loop. The video is kept outside the repository. Then the owner wrote (verbatim):

> Please make the video demo have some sound and background music that suits the video. Then I want you to make a downloadable apk file on the web for users to download and use. Once you are done then you can push to git. Any questions?

## The AI's questions and the owner's answers

The computer had no Java and no Android tools, so the AI asked three questions. The owner chose the option the AI recommended each time:

- **How to build the APK:** "Install tools here (Recommended)": the AI installs Java and Google's Android command-line SDK on the owner's computer and checks the APK there before anything is pushed. (The other options were building it on GitHub, or no APK and an installable web app instead.)
- **Where visitors download it:** "GitHub Release + site button (Recommended)": the APK is published as a public GitHub Release, and the web app gets a button that links to it, which keeps the file out of git. (The other option was putting the file in the site itself.)
- **The music:** "I compose it in code (Recommended)": an original track made in code, with soft click and whoosh sounds timed to the video, so there are no licence problems. (The other option was a royalty-free track the owner would choose.)

While the AI was working, the owner added (verbatim):

> https://github.com/Michalentz/CUHKSZ-Wayfinder
> just to add this is the github link now

## How the AI read it

- **"Sound and background music":** music for the whole loop, plus interface sounds where the video shows them: a click for each click, a tick for each key typed, and a whoosh for each camera flight. It is added to both the 13-second and the 29-second video. The music loops seamlessly with the picture.
- **"A downloadable apk file on the web":** the same web app, wrapped as an Android app with Capacitor so it works offline and keeps "My location" on the phone. The button is in the web app's About panel, and it is hidden inside the Android app itself.
- **"The github link now":** the repository had been renamed from CUHK-VR to CUHKSZ-Wayfinder (the old address redirects). The download link uses the new name.

What was done is decision D44 in `docs/SOURCE_AUDIT.md`, with the AI's choices listed as P19-1 to P19-6.
