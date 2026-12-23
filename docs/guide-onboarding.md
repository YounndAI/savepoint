# Onboarding

The first time savepoint runs, the band shows a short welcome with **Set it up** and **Use defaults**. Setup then opens in the settings dock with seven steps and a Done page. Every step has **Use defaults**, **Back** and **Next**; when translated labels leave no room for Back beside Next, Back moves below Next. Run setup again with `/savepoint setup`. Use `/savepoint setup next`, `back`, `finish` or `defaults` to control setup from the prompt.

**Use defaults** sets Save for me at 75% and keep warm off. Everything else keeps its default.

## Step 1 of 7: Language

Pick the language savepoint speaks. The choices are **Auto**, English and every language file installed with savepoint, each by its own name. **Auto** follows Claude Code's language setting when savepoint has that language, otherwise English.

## Step 2 of 7: Where

- **This project** (default): saves sit with the project they belong to.
- **Another folder**: keep this chat's saves elsewhere, such as a notes vault.

## Step 3 of 7: When

Context fills as you work. savepoint acts at the save point, before Claude compacts the chat on its own.

- **Remind me**: at your save point the band asks you to save; press Save now when it suits you.
- **Save for me** (default): saves on its own at the save point.
- **Save + compact**: saves, then compacts and carries on from the save.
- **Off**: never reminds you and never saves on its own; Save now in the drawer still works.

With Save for me or Save + compact, the step also has the **Save as you go** switch, on by default: savepoint then also saves when you pause, before the save point.

## Step 4 of 7: Who writes

A model reads the chat and writes the save. Pick the model for quick saves and for compaction. Haiku is lightest and Sonnet keeps more detail; Same as chat uses the model you are chatting with.

## Step 5 of 7: Keep warm

An idle chat goes cold and the next reply re-reads the whole chat. savepoint can keep it warm for as long as you pick; each ping is a small request that counts toward your plan limits. Off by default. This step also has the Motion switch for the band's art.

## Step 6 of 7: Usage

Near your usage limit, the band can offer once to save the chat first.

- **Offer to save** (default): one prompt per usage window, then it stays out of the way.
- **Never ask**: no prompt. Save now in the band still works.

The step shows what the prompt looks like. You can change this later in Settings, Saving.

## Step 7 of 7: Per message

Two optional features that act on each message you send. Both stay off until you turn them on.

- **Effort per message**: Auto lowers effort for simple messages.
- **Quicker model** (experimental): sends simple messages in short chats (under 150k tokens) to Haiku.

## Done

A summary of your picks. Press **Finish** and the band appears.
