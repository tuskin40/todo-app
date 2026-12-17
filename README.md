# Interlard.io Todo

A small todo app built with vanilla HTML, CSS, and JavaScript. It uses a quiet green theme with CSS custom properties so its palette can be adapted to a CSS theme system.

## Start

Open `index.html` in a modern browser. Choose **Open JSON** and select `interlard-tasks.json`, or choose **Create JSON** to make a data file. Browsers that support the File System Access API can save changes directly to the selected file. The app remembers the file handle when the browser allows it; if permission expires, reopen the JSON file.

For browsers without direct file access, opening a JSON file imports it for the current session and **Download a copy** saves changes. The app settings (theme, default sort, and selected task view) are stored in browser local storage.

## Task fields

- Start date (defaults to today)
- Source
- Description
- Done date
- Status history with one or more date and status entries

Tasks are stored in a JSON object with a `tasks` array. Each task's status history starts with an `Open` entry by default. Marking a task done adds a dated `Done` entry.

## Themes

Settings include the UITE starter kit's Neumorphism, Neobrutalism, Flat Design, and Material Design themes, plus light/dark mode and round/square borders. Theme settings are saved in local storage. Optional theme rotation is off by default; when enabled, the app chooses a different theme at startup.
