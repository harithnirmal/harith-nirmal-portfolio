/**
 * Hari Art Photography — Zero-API-Key Google Drive Album Endpoint
 *
 * SETUP (takes ~1 minute, 100% free, no Google Cloud Console or MFA needed):
 * 1. Open https://script.google.com and click "New project".
 * 2. Delete the default code and paste this entire file.
 * 3. Click "Deploy" -> "New deployment" -> select type "Web app":
 *      - Execute as: Me
 *      - Who has access: Anyone
 * 4. Click "Deploy", authorize Google Drive read access when prompted,
 *    and copy the resulting Web App URL (ends with /exec).
 * 5. Paste that URL into "appsScriptUrl" inside albums.json in your GitHub repo.
 */

const DEFAULT_FOLDER_ID = "1ZIViSNTmZIK8u1SHvZRr8DvXWG7rbv61";

function doGet(e) {
  try {
    const folderId =
      (e && e.parameter && e.parameter.folderId && e.parameter.folderId.trim()) ||
      DEFAULT_FOLDER_ID;

    const folder = DriveApp.getFolderById(folderId);
    const iterator = folder.getFiles();
    const files = [];

    while (iterator.hasNext()) {
      const file = iterator.next();
      const mime = file.getMimeType() || "";
      if (mime.indexOf("image/") === 0 && !file.isTrashed()) {
        files.push({
          id: file.getId(),
          name: file.getName(),
          width: 0,
          height: 0,
        });
      }
    }

    // Natural sort (e.g. IMG_2.jpg before IMG_10.jpg)
    files.sort(function (a, b) {
      return a.name.localeCompare(b.name, undefined, {
        numeric: true,
        sensitivity: "base",
      });
    });

    // Strip filenames before returning so the public response stays minimal & view-only
    const payload = {
      ok: true,
      count: files.length,
      files: files.map(function (f) {
        return { id: f.id, width: f.width, height: f.height };
      }),
    };

    return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(
      ContentService.MimeType.JSON
    );
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: err && err.message ? err.message : String(err) })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}
