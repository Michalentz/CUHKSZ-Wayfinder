# Prompt 22: the WeChat Mini Program (2026-12-17)

The day before, the owner asked (verbatim):

> i have a question, is there a way to make a copy and convert it to code that can be deployed in wechat mini programs?

Then the owner wrote (verbatim), followed by a pasted list of requirements (verbatim):

> Could you duplicate this project but i want you to
>
> Convert my existing web application into a native WeChat Mini Program.
>
> Requirements:
> - Preserve the existing UI, functionality and user experience.
> - Reuse existing business logic, data and assets wherever possible.
> - Do not use web-view.
> - Use native WeChat APIs or a suitable open-source framework.
> - Ensure compatibility with WeChat on iOS and Android.
> - Avoid paid services and subscriptions.
> - Create the Mini Program in a separate folder without modifying
>   the original website.
> - Generate all necessary configuration files.
> - Make the project ready to import into WeChat Developer Tools.
> - Identify and resolve unsupported browser APIs.
> - Provide testing and deployment instructions.
>
> REMEMBER to make a duplicate so the original code doesnt get lost

While the AI was working, the owner added (verbatim): "just keep going, but once you are done tell me the file location".

The AI asked no questions. The work is in this copy of the project; the original folder was not changed. See `wechat/README.md`.

## In WeChat Developer Tools

The owner then opened the project in WeChat Developer Tools and wrote (verbatim), each time with a screenshot:

> i uploaded it to wechat dev tools and this is what popped up

(DevTools said that `app.json` was not found in the project root.)

> this is the result on wechat develpment tools, any idea how to fix it. Dont generate the solutions yet, tell me what it is first

(The map showed, the UI did not.) The owner then sent the console errors and screenshots of DevTools' AppData and Wxml panels, without text, as the AI asked for them, and wrote (verbatim):

> the other buildings are also not rendering. and for the theader theres still nothing popping up

After the AI explained the causes, the owner wrote (verbatim):

> make the fix

The owner then sent a screenshot, without text, of the message "The 3D map needs WebGL, which this device does not offer." in the simulator.

## The folder is lost and rebuilt

The owner asked (verbatim):

> which folder should i use to upload to dev tools?

Then the owner sent a screenshot of a DevTools console error ("项目身份已改变，请重试当前操作") and wrote (verbatim):

> this is what it shows now

The AI found that the folder now held only DevTools' starter project. The owner sent a screenshot of the folder, without text, and wrote (verbatim):

> i deleted the file in devtool orginally and reimported this folder. Is that the cause>

> can you rebuild in the old folder?

While the AI was rebuilding, the owner wrote (verbatim):

> Once you are done, push to git so i dont lose the progress

The AI asked where to push. Of four options (a new private repository, a new public repository, the website repository's `milestone-6`, or a new branch in the website repository), the owner chose "Website repo, new branch". The owner then wrote (verbatim) "let me know long this would take", "so it is done?" and "let me know when it is done".

