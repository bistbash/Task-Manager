// tasks api: fetch sheet data as tasks + headers
import { getSheetsClient } from "../../lib/googleSheets";

export default async function handler(req, res) {
  const {
    spreadsheetId,
    sheetName = "Sheet1",
    colStart = "A",
    colEnd = "Z",
  } = req.query;

  if (!spreadsheetId) {
    return res.status(400).json({ error: "Missing spreadsheetId" });
  }

  try {
    const sheets = await getSheetsClient();
    const range = `${sheetName}!${colStart}1:${colEnd}`;

    const response = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range,
    });
    const [headers, ...rows] = response.data.values || [];

    if (!headers) return res.status(400).json({ error: "No headers found" });

    const tasks = rows.map((row) => {
      const task = {};
      headers.forEach((h, i) => {
        task[h] = row[i] ?? null;
      });
      return task;
    });

    res.status(200).json({ tasks, headers });
  } catch (error) {
    console.error("Google Sheets API Error:", error);
    res.status(500).json({ error: "Server error" });
  }
}
