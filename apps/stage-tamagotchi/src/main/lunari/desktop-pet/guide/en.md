# Desktop companion

[Tiếng Việt](vi)

The character steps out of the AIRI window and stands on your taskbar. You can grab, drag and throw the character, and write the lines it says.

## Turn it on

Go to **Settings → Lunari Settings** and turn on **Desktop companion**. To adjust it, click **Configure** right below.

The AIRI buttons are hidden while it is on. Click the character to bring them back for a few seconds. To open the chat right away, press **Ctrl + Alt + C**; change the keys under **Settings → System → Window Shortcuts**.

## Grab and throw

Hold the mouse on a hand, the body, the head or the hips, then drag. Each spot gets its own reaction, and too many grabs by the hips will annoy the character.

- Pull a hand sideways: the character follows you.
- Put the character down on the top edge of another window: it sits there and moves along with the window. There has to be room above. Close, minimize or maximize the window and the character falls. Behind another window it stays seated, unless AIRI is pinned on top or the other app is in full screen.
- Let go mid-swing: the character flies off. Throw too hard and it takes a bad fall. You can grab it again once it is back on its feet.

Too big or too small? Change **Scale**. If you don't want the character to fall, turn off **Fall when released**.

## Moving by itself

Now and then the character walks along the taskbar, sometimes a few steps, sometimes all the way to the edge of the screen. Set how often with **Walk along the taskbar**, or turn it off there. If it gets in your way, drag it elsewhere or put it on a window: it never walks off while it sits. There it looks around, swings its legs or leans back on its hands now and then; **Move while sitting** sets how often.

## Write your own lines

Lines live in a *scenario pack*. The built-in pack can't be edited, so make your own copy:

1. On the settings page, click **Edit scenario packs**.
2. Pick **Built-in** and click **Duplicate**.
3. Open a situation, such as **Grabbed by the head**, then edit or add lines.
4. Click **Use this pack**.

There is no save button to press. Each line has a preview button that plays it on the character.

Give a situation a few lines so it doesn't repeat itself. To hear one more often, raise its **Weight**.

## Add a voice

For each line, you can:

- **Choose a file**: a WAV, OGG or MP3 of up to 15 seconds.
- **Make with TTS**: uses the voice set for your character.

A line without a voice still shows in the speech bubble.

Voice too early for the motion? Raise **Speaks after** for that situation.

## Change faces and motions

Set a face for a whole situation or for a single line. The choices come from the model in use, so turn the companion on first.

Motions are `.vrma` files. You can leave them alone: the app has its own for being held, falling and landing.

## Share a pack

Click **Export** to save the pack as one file, voices and motions included. On the other computer, click **Import**.

If the pack uses someone else's voice, ask them before you share it.

## If something is wrong

- **You can't grab the character:** turn on **Show grab zones** to see where to grab.
- **The character stays silent:** check **Reaction voice volume**, and that the situation has lines.
- **Movement stutters:** in **Lunari Settings → Graphics**, turn on **Use the discrete GPU**, then restart AIRI.
- **You changed too much:** click **Restore defaults** at the bottom of the settings page. Your scenario packs stay as they are.
