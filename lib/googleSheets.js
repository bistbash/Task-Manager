// google sheets api client using service account
import { google } from "googleapis";
import fs from "fs";
import path from "path";

export async function getSheetsClient() {
  const keyPath = path.join(process.cwd(), "keys", "service-account.json");
  const credentials = JSON.parse(fs.readFileSync(keyPath, "utf8"));

  const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });

  const client = await auth.getClient();
  return google.sheets({ version: "v4", auth: client });
}
