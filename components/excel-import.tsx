"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, LoaderCircle, UploadCloud } from "lucide-react";
import { useRouter } from "next/navigation";
import { readSheet } from "read-excel-file/browser";

const columns = ["Id", "Member Name", "Mobile Number", "Group", "Leader Name", "Leader Mobile Number"] as const;
const phonePattern = /^\+[1-9]\d{7,14}$/;
type Row = Record<(typeof columns)[number], string>;
type Issue = { row?: number; level: "error" | "warning"; message: string };
type ImportResult = { members: number; leaders: number; groups: number };

function clean(value: unknown) {
  return value == null ? "" : String(value).trim();
}

function normalizePhone(value: string) {
  const compact = value.replace(/[\s()-]/g, "");
  if (/^\d{10}$/.test(compact)) return `+91${compact}`;
  if (/^91\d{10}$/.test(compact)) return `+${compact}`;
  return compact;
}

export function ExcelImport() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [phase, setPhase] = useState<"reading" | "saving" | null>(null);
  const [saveError, setSaveError] = useState("");
  const [result, setResult] = useState<ImportResult | null>(null);
  const [confirmReplacement, setConfirmReplacement] = useState(false);

  async function select(nextFile: File) {
    setPhase("reading");
    setFile(nextFile);
    setRows([]);
    setIssues([]);
    setSaveError("");
    setResult(null);
    setConfirmReplacement(false);
    try {
      const [header, ...sheetRows] = await readSheet(nextFile, "Member list");
      const headers = (header || []).map(clean);
      const indexes = columns.map(column => headers.indexOf(column));
      const missing = columns.filter((_, index) => indexes[index] < 0);
      if (missing.length) {
        setIssues(missing.map(column => ({ level: "error", message: `Missing required column "${column}".` })));
        return;
      }

      const found: Issue[] = [];
      const seenIds = new Map<string, number>();
      const seenMobiles = new Map<string, number>();
      const nextRows = sheetRows.flatMap((values, index) => {
        if (!values.some(value => clean(value) !== "")) return [];
        const row = Object.fromEntries(columns.map((column, columnIndex) => {
          const value = clean(values[indexes[columnIndex]]);
          return [column, column.endsWith("Mobile Number") ? normalizePhone(value) : value];
        })) as Row;
        if (!row["Leader Name"] && !row["Leader Mobile Number"]) row["Leader Name"] = "Not Assigned";
        const rowNumber = index + 2;
        if (!row.Id) found.push({ row: rowNumber, level: "error", message: "Member ID is missing." });
        if (!row["Member Name"]) found.push({ row: rowNumber, level: "error", message: "Member name is missing." });
        if (!phonePattern.test(row["Mobile Number"])) found.push({ row: rowNumber, level: "error", message: "Member mobile number is invalid." });
        if (!row.Group) found.push({ row: rowNumber, level: "error", message: "Group number is missing." });
        if (row["Leader Name"].toLowerCase() !== "not assigned" &&
          (!row["Leader Name"] || !phonePattern.test(row["Leader Mobile Number"]))) {
          found.push({ row: rowNumber, level: "error", message: "Leader name or mobile number is invalid." });
        }
        const previousId = seenIds.get(row.Id);
        if (row.Id && previousId) {
          found.push({ row: rowNumber, level: "error", message: `Member ID also appears on row ${previousId}. Give each row its own ID so both records can be saved.` });
        }
        const previousMobile = seenMobiles.get(row["Mobile Number"]);
        if (previousMobile) {
          found.push({ row: rowNumber, level: "warning", message: `Mobile number also appears on row ${previousMobile}. Both records will be imported for review.` });
        }
        if (row.Id && !previousId) seenIds.set(row.Id, rowNumber);
        if (row["Mobile Number"] && !previousMobile) seenMobiles.set(row["Mobile Number"], rowNumber);
        return [row];
      });
      if (!nextRows.length) found.push({ level: "error", message: "The worksheet contains no member records." });
      if (nextRows.length > 5000) found.push({ level: "error", message: "This workbook exceeds the 5,000-row import limit." });
      setRows(nextRows);
      setIssues(found);
    } catch {
      setIssues([{ level: "error", message: 'Choose a readable .xlsx file with a worksheet named "Member list".' }]);
    } finally {
      setPhase(null);
    }
  }

  async function save() {
    if (!file || !rows.length || !confirmReplacement || phase || issues.some(issue => issue.level === "error")) return;
    setPhase("saving");
    setSaveError("");
    try {
      const response = await fetch("/api/admin/import", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ fileName: file.name, confirmReplacement, rows }),
      });
      const outcome = await response.json().catch(() => null);
      if (!response.ok) {
        setSaveError(outcome?.error || "The import could not be confirmed. Check Import History before retrying.");
      } else if (typeof outcome?.members === "number" && typeof outcome?.leaders === "number" &&
        typeof outcome?.groups === "number") {
        setResult(outcome);
        router.refresh();
      } else {
        setSaveError("The import could not be confirmed. Check Import History before retrying.");
      }
    } catch {
      setSaveError("The connection was interrupted. Check Import History before retrying.");
    } finally {
      setPhase(null);
    }
  }

  if (result) return (
    <section className="card" style={{ padding: 24, textAlign: "center" }} aria-live="polite">
      <CheckCircle2 size={44} color="var(--green)" />
      <h2>Roster replaced</h2>
      <p className="lead">The database now contains {result.members} members, {result.leaders} leaders and {result.groups} groups.</p>
      <Link className="button button-primary" href="/admin/members">View People &amp; roles</Link>
    </section>
  );

  const errors = issues.filter(issue => issue.level === "error").length;
  const warnings = issues.length - errors;
  const leaders = new Set(rows.filter(row => row["Leader Name"].toLowerCase() !== "not assigned").map(row => row["Leader Mobile Number"]));
  const groups = new Set(rows.map(row => row.Group).filter(Boolean));
  return (
    <section className="card" style={{ padding: 20 }}>
      <div className="upload-zone">
        <UploadCloud size={34} aria-hidden="true" />
        <h2 style={{ fontSize: 20 }}>Choose an Excel workbook</h2>
        <p className="lead">Use an .xlsx file with a “Member list” worksheet.</p>
        <input type="file" accept=".xlsx" aria-label="Choose Excel workbook" disabled={!!phase} onChange={event => {
          const selected = event.currentTarget.files?.[0];
          if (selected) void select(selected);
        }} />
      </div>
      {phase === "reading" && <p role="status">Reading workbook…</p>}
      {file && phase !== "reading" && (
        <div style={{ marginTop: 20 }}>
          <h3>{file.name}</h3>
          <p className="lead">{rows.length} member rows · {leaders.size} leaders · {groups.size} groups</p>
          {saveError && <p className="alert alert-error" role="alert">{saveError}</p>}
          {errors > 0 ? <p className="alert alert-error" role="alert">Fix the {errors} validation {errors === 1 ? "error" : "errors"} below to save the roster.</p> : (
            <>
              <p className="alert alert-error">This backs up the current setup, then replaces the roster and clears existing Admin and Leader access, PIN setup, manual assignments and Association Leadership contacts. Your Super Admin login is preserved.</p>
              <label className="replace-confirmation">
                <input type="checkbox" checked={confirmReplacement} disabled={!!phase}
                  onChange={event => setConfirmReplacement(event.target.checked)} />
                I want this workbook to replace the current setup.
              </label>
              <button className="button button-danger button-full" disabled={!!phase || !confirmReplacement} onClick={save}>
                {phase === "saving" ? <><LoaderCircle size={18} /> Replacing roster…</> : "Back up and replace roster"}
              </button>
            </>
          )}
          {issues.length > 0 && (
            <details style={{ marginTop: 18 }} open={errors > 0 ? true : undefined}>
              <summary>Validation ({errors} errors, {warnings} warnings)</summary>
              <ul style={{ maxHeight: 210, overflow: "auto" }}>
                {issues.slice(0, 100).map(({ row, level, message }, index) => (
                  <li key={index} style={{ color: level === "error" ? "var(--danger)" : "var(--warning)" }}>{row ? `Row ${row}: ` : ""}{message}</li>
                ))}
              </ul>
            </details>
          )}
          {rows.length > 0 && (
            <details style={{ marginTop: 18 }}>
              <summary>Preview member rows</summary>
              <div className="table-wrap" style={{ maxHeight: 330 }}>
                <table>
                  <thead><tr>{columns.map(column => <th key={column}>{column}</th>)}</tr></thead>
                  <tbody>{rows.slice(0, 50).map((row, index) =>
                    <tr key={index}>{columns.map(column => <td key={column}>{row[column]}</td>)}</tr>,
                  )}</tbody>
                </table>
              </div>
              <p className="fineprint">Showing up to 50 rows.</p>
            </details>
          )}
        </div>
      )}
    </section>
  );
}
