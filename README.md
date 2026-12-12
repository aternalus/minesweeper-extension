# Minesweeper Chrome Extension

A clean, minimal Minesweeper that lives in your Chrome toolbar.

## Features
- **3 difficulties:** Easy (9×9, 10 mines), Medium (16×16, 40 mines), Hard (30×16, 99 mines)
- **Controls:** click once to place or remove a flag, double-click to clear a tile
- **Chording:** double-click a number whose flags are all placed to clear the tiles around it
- **Safe start:** your first clear never hits a mine
- **Saved progress:** the board, flags and timer are restored every time you reopen it
- **Best times** per difficulty, plus light and dark mode (follows your system setting)

## Setup

1. **Download the code**
   - Click the green **Code** button on this page, choose **Download ZIP**, and unzip it, **or**
   - clone it with git:
     ```bash
     git clone https://github.com/aternalus/minesweeper-extension.git
     ```
2. **Open the extensions page:** go to `chrome://extensions` in Chrome.
3. **Turn on Developer mode** using the switch in the top-right corner.
4. **Load the extension:** click **Load unpacked** and select the `minesweeper-extension` folder (the one that contains `manifest.json`).
5. **Pin it:** click the puzzle-piece icon in the toolbar and pin **Minesweeper**.

Click the icon to play. Click anywhere outside the window to close it; your game is saved and resumes when you reopen it.

Works in other Chromium browsers too (Edge, Brave, Opera) through their extensions page.

## Updating
If you cloned it, run `git pull`, then click the reload icon on the Minesweeper card in `chrome://extensions`. If you downloaded the ZIP, replace the folder with a new download and reload the extension the same way.

## Notes
- The timer pauses while the window is closed.
- Changing difficulty starts a new game.
- To adjust how fast a double-click must be, edit `DOUBLE_CLICK_MS` at the top of `popup.js`.

## Files
| File | Purpose |
|------|---------|
| `manifest.json` | Extension configuration (Manifest V3) |
| `popup.html` / `popup.css` / `popup.js` | The game window, styling and logic |
| `icons/` | Toolbar and store icons |
