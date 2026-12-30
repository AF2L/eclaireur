# Éclaireur

[Français](README.md) · **English**

**A file explorer for Mac, made for AIs: they search, it shows. You watch and you talk.**

[![Watch the video](video/apercu.jpg)](video/eclaireur.mp4)

*Under two minutes, in French, with sound. The documents, pictures and voices are all made up. Nothing is sped up, only empty waiting time was cut. The AI's answer was prepared in advance.*

> **Éclaireur only speaks and understands French for now.** The screens and the guide are in French too.

## The idea

An AI can read your files, but it is bad at showing them to you: you get a summary in a chat, or a window designed for a mouse.

Éclaireur ("the scout") is the missing screen. The AI says what to show. Éclaireur opens the real document, scrolls to the right passage by itself, highlights it, and puts the answer next to its proof. If the highlighted words are not in the document, it refuses to show them.

It also works with no AI connected: you talk, it opens, searches and tidies up.

- **Look**: photos, PDF, Word, Excel, videos, sounds, ZIP. "Ana, open the statues", then "zoom in on the person in the middle".
- **Search**: in file names and in the text of your documents, even scanned ones.
- **Act**: copy, move, rename, delete, eject a disk. Always confirmed with "Ana, oui" ("Ana, yes"), and "Ana, annule" ("Ana, undo") takes it back.
- **Tidy up**: it suggests where each loose file should go. You say yes or no.
- **Find a name** for a photo or a document, using the Apple model installed on the Mac.

What is said in the video:

| In French | In English |
|---|---|
| Ana, ouvre les photos | Ana, open the photos |
| Ana, ouvre le lac | Ana, open the lake |
| Ana, zoome sur la partie gauche | Ana, zoom in on the left side |
| Ana, la photo suivante | Ana, next photo |
| Ana, zoome sur la personne du milieu | Ana, zoom in on the person in the middle |
| Ana, copie le lac et le grand arbre dans Vacances | Ana, copy the lake and the big tree to Vacances (Holidays) |
| *Someone else:* Oui | Yes. *Nothing happens: "Ana" was not said* |
| Ana, oui | Ana, yes |
| Ana, supprime la pomme | Ana, delete the apple |
| Ana, annule | Ana, undo |
| Ana, ouvre le numéro deux | Ana, open number two |
| Ana, cherche un nom pour la photo | Ana, find a name for this photo |
| Ana, cherche la facture du garage | Ana, look for the garage invoice |
| Ana, ouvre celle de juillet | Ana, open the July one |
| Ana, est-ce que l'assurance rembourse la fuite de la cuisine ? | Ana, does the insurance cover the kitchen leak? |
| Ana, trie mes téléchargements | Ana, sort my downloads |

## Alongside Freefall or Skydive

[Freefall](https://github.com/walidboulanouar/freefall) and Skydive, in ChatGPT, act on the Mac for you: they click, type and open things. Éclaireur does not replace them. It takes care of the other half: **showing** what an AI found in your files, in a way you understand at a glance.

It speaks MCP, the common language of AIs. It is designed to complement these tools, but has not been tried with them yet.

## What leaves your Mac, and what does not

- **With no AI connected, nothing leaves the Mac.** Dictation, reading scanned documents, the voice and the search all run on the machine.
- **With an online AI**, such as Claude, it receives the names of the files in the open folder, the documents it chooses to read, and your questions. Never the sound of your voice.
- You can close a folder to the AI, and turn the microphone off with one click. It is off when you start.

## Try it

You need a Mac with an Apple chip, macOS 26 or later, Xcode, and [Node](https://nodejs.org) 22 or later.

```bash
git clone https://github.com/AF2L/eclaireur.git && cd eclaireur
./app/installer.sh
```

The app is built on your Mac, then placed in Applications. On first launch it asks for the microphone and for access to your files.

To make it answer out loud (optional, about 1.5 GB):

```bash
./app/installer-voix.sh
```

## Connect an AI

With Claude Code, opened in this folder, it is ready to go (`.mcp.json`). For any other AI that speaks MCP: `node moteur/mcp.mjs`. From a plain terminal: `node moteur/ia.mjs aide`.

The AI gets ten tools. It can read, show and suggest. Through Éclaireur, it moves nothing without your "Ana, oui".

## What it does not do yet

- It is a prototype, tried on a single Mac.
- It only speaks French.
- It does not recognise who is talking: someone else can say "Ana, oui".
- An AI that has a terminal can cheat and answer in your place.
- The names found by Apple's model are sometimes wrong: it took a baby seal for a bear.
- A conversation next to you makes it miss requests. When that happens, it touches nothing.
- Disk operations were tried on fake disks, not on a real SSD.

## Tests

`./essais/lancer.sh` runs everything, in the real window: more than 700 sentences said the way people talk, damaged files, odd names. The real microphone is never opened. Some tests need the voice and Apple Intelligence.

## Made with

- Ana's voice: [Pocket TTS](https://github.com/kyutai-labs/pocket-tts), by Kyutai (MIT code, CC BY 4.0 model), "estelle" voice.
- In the video, the voices asking are also made with Pocket TTS: "michael", from the [VCTK](https://datashare.ed.ac.uk/handle/10283/3443) corpus (CC BY 4.0), and "marius", donated by a volunteer (CC0).
- Dictation, Vision, Spotlight and Apple Intelligence, provided by macOS.
- The [Schibsted Grotesk](https://github.com/schibsted/schibsted-grotesk) typeface (OFL licence).
- The sample pictures are 3D renders made with Blender. The characters come from [MakeHuman](http://www.makehumancommunity.org) (CC0).

The sample documents are made up: no real person, no real company.

Idea and choices: AF2L. The code was written with Claude. No licence has been chosen for this project yet.
