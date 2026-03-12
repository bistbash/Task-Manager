import { getSheetsClient } from "../../lib/googleSheets";

export default async function handler(req, res) {
  const { spreadsheetId, sheetName, colStart = "A", colEnd = "Z" } = req.query;

  if (!spreadsheetId || !sheetName) {
    return res
      .status(400)
      .json({ error: "Missing spreadsheetId or sheetName in query" });
  }

  if (!/^[A-Z]+$/.test(colStart) || !/^[A-Z]+$/.test(colEnd)) {
    return res.status(400).json({ error: "Invalid colStart or colEnd format" });
  }

  const sheets = await getSheetsClient();
  const range = `${sheetName}!${colStart}1:${colEnd}`;

  try {
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range,
    });

    const [headers, ...rows] = response.data.values || [];
    if (!headers) return res.status(400).json({ error: "No headers found" });

    // get: return all rows with row index
    if (req.method === "GET") {
      const formatted = rows.map((row, i) => {
        const entry = {};
        headers.forEach((header, j) => {
          entry[header] = row[j] ?? null;
        });
        entry._rowIndex = i + 2; // 1-based sheet row (header is row 1)
        return entry;
      });
      return res.status(200).json({ data: formatted });
    }

    // post: append a new row
    if (req.method === "POST") {
      const body = req.body;
      if (typeof body !== "object" || Array.isArray(body)) {
        return res.status(400).json({ error: "Body must be a JSON object" });
      }
      const row = headers.map((h) => body[h] ?? "");
      await sheets.spreadsheets.values.append({
        spreadsheetId,
        range,
        valueInputOption: "USER_ENTERED",
        insertDataOption: "INSERT_ROWS",
        resource: { values: [row] },
      });
      return res.status(201).json({ message: "Entry added" });
    }

    // delete: remove row by rowIndex
    if (req.method === "DELETE") {
      const { rowIndex } = req.body;
      if (!rowIndex) {
        return res.status(400).json({ error: "rowIndex required in body" });
      }

      const sheetId = await getSheetId(sheets, spreadsheetId, sheetName);

      await sheets.spreadsheets.batchUpdate({
        spreadsheetId,
        requestBody: {
          requests: [
            {
              deleteDimension: {
                range: {
                  sheetId,
                  dimension: "ROWS",
                  startIndex: rowIndex - 1,
                  endIndex: rowIndex,
                },
              },
            },
          ],
        },
      });

      return res.status(200).json({ message: "Entry deleted" });
    }

    // put: update row by rowIndex
    if (req.method === "PUT") {
      const { rowIndex, updates } = req.body;
      if (!rowIndex || typeof updates !== "object") {
        return res
          .status(400)
          .json({ error: "rowIndex and updates required in body" });
      }

      // get existing row (rowIndex - 2 because rows array excludes header row)
      const row = rows[rowIndex - 2];
      if (!row) return res.status(404).json({ error: "Row not found" });

      const fullRow = [...row];
      headers.forEach((header, i) => {
        if (updates.hasOwnProperty(header)) {
          fullRow[i] = updates[header];
        }
      });

      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: `${sheetName}!${colStart}${rowIndex}:${colEnd}${rowIndex}`,
        valueInputOption: "USER_ENTERED",
        resource: { values: [fullRow] },
      });

      return res.status(200).json({ message: "Entry updated" });
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (err) {
    console.error("Google Sheets API Error:", err.message || err);
    return res.status(500).json({ error: "Server error" });
  }
}

async function getSheetId(sheets, spreadsheetId, sheetName) {
  const res = await sheets.spreadsheets.get({ spreadsheetId });
  const sheet = res.data.sheets.find((s) => s.properties.title === sheetName);
  if (!sheet) throw new Error(`Sheet "${sheetName}" not found`);
  return sheet.properties.sheetId;
}
