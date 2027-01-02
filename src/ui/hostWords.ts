// What's said differently in a browser and in the desktop version (#407): where games are kept, and what to do when
// something won't work. playerWords.test.ts keeps a browser's words out of everything else.
import { desktop } from "./desktop";

const BROWSER = {
  awayQuiet: "Sound stops when you switch to another window or tab.",
  awayLoud: "Sound carries on when you switch to another window or tab.",
  /** After "couldn't be added: " and the like. */
  noRoomFor: "this browser has no room left. Delete a game you don't need first.",
  wontKeep: "this browser won't keep saved games.",
  gone: "It isn't kept in this browser any more.",
  lastGameNotListed: "This browser has no room for saved games, so your last game isn't listed. It's still kept: make room, then reload the page.",
  /** For the Pause screen's one line, and then to say out loud. `orExport`: whether the game can be exported. */
  fewerPoints: "This browser is running out of room for saved games, so this one keeps fewer Earlier points. Deleting a game you don't need makes room.",
  fullLine: "Not being saved: this browser has no room left.",
  full: (orExport: boolean) => `This browser has no room left, so your game isn't being saved. Delete a game you don't need${orExport ? ", or export this one to keep it" : ""}.`,
  blockedLine: "Not being saved: this browser won't keep anything.",
  blocked: (orExport: boolean) => `This browser won't let the game save${orExport ? ". Export your station to keep it" : ", so it's lost when you close the page"}.`,
  /** Follows why a file was refused. */
  update: "Reload the page to update, then try again.",
  noCamera: "Camera mode couldn't be downloaded. Check your connection, then reload the page.",
  noGraphics:
    "Your saved games are safe. The game needs WebGL, which this browser isn't letting it use. Turn on graphics acceleration in the browser's settings and start the browser again. If that doesn't help, update the driver for your graphics card, or try another browser.",
  graphicsStopped: "Your graphics card stopped drawing the game. Start the game again to carry on. If it keeps happening, close other tabs, or update the driver for your graphics card.",
};

const DESKTOP: typeof BROWSER = {
  awayQuiet: "Sound stops when you switch to another window.",
  awayLoud: "Sound carries on when you switch to another window.",
  noRoomFor: "there's no room left on your computer's disk. Free some space first.",
  wontKeep: "the game can't write its save files. Your antivirus may be stopping it.",
  gone: "Its save file isn't there any more.",
  lastGameNotListed: "There's no room for saved games on your computer's disk, so your last game isn't listed. It's still kept: free some space, then start the game again.",
  fewerPoints: "Your computer's disk is nearly full, so this game keeps fewer Earlier points. Free some space to keep them all.",
  fullLine: "Not being saved: your computer's disk is full.",
  full: () => "Your computer's disk is full, so your game isn't being saved. Free some space and it will be.",
  blockedLine: "Not being saved: the game can't write its save files.",
  blocked: (orExport) => `The game can't write its save files. Your antivirus may be stopping it: allow Earthstar in its settings${orExport ? ", or export your station to keep it" : ", or this game is lost when you quit"}.`,
  update: "Update the game, then try again.",
  noCamera: "Camera mode couldn't be opened. Quit the game and start it again. If that doesn't help, reinstall it.",
  noGraphics:
    "Your saved games are safe. Restart your computer, then try again. If that doesn't help, update the driver for your graphics card: NVIDIA, AMD and Intel each have an app that does it. The game needs a graphics card that can run WebGL 2, as nearly all made since 2012 can.",
  graphicsStopped: "Your graphics card stopped drawing the game. Start the game again to carry on. If it keeps happening, update the driver for your graphics card, and close other programs that use a lot of graphics.",
};

export const HOSTS = { browser: BROWSER, desktop: DESKTOP };
/** The words for where the game is running. */
export const hostWords = (): typeof BROWSER => (desktop() ? DESKTOP : BROWSER);
