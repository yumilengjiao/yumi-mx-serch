# Manual test: open search without an HTML root

Run `pnpm build:firefox`, open `about:debugging#/runtime/this-firefox`, and temporarily load `dist/firefox/manifest.json`. If the add-on is already loaded from that directory, click **Reload** after rebuilding.

1. Open a normal page such as `https://example.com/` and wait for it to finish loading. Press `Alt+X` to confirm that the in-page palette opens, then press `Esc` to close it. Use your configured shortcut if you changed the default.
2. Press `Ctrl+Shift+K` to open Firefox's **Web Console**, not the Browser Console. Run the command below. If it returns `true`, the `<html>` root is gone and the page goes blank. This affects only the current tab; refreshing restores it.

      ```js
      document.documentElement.remove(); document.documentElement === null;
      ```

3. Close Developer Tools and click the blank page. **Do not refresh.** Press `Alt+X` and check that you can type in the search box. Firefox normally opens the toolbar popup. If it rejects a programmatic popup, as Firefox 140 does by default in this scenario, the extension opens a standalone search window. Neither surface is rendered inside the page.
4. Enter a URL that is not already open, wait for the result, and press `Enter`. With the default settings, the URL should open in a new tab in the original browser window, leaving the test tab intact. To test only opening and closing, press `Esc`; you can also close the standalone search window by pressing `Alt+X` again.

This reliably tests an existing document with no HTML root. It does not reproduce a navigation that has not yet received a server response. An apparently blank page is not enough on its own: the browser may already have created an `<html>` element.
