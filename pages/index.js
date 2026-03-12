import { useEffect, useState } from "react";

const SPREADSHEET_ID = process.env.NEXT_PUBLIC_SPREADSHEET_ID;
const SHEET_NAME = process.env.NEXT_PUBLIC_SHEET_NAME;
const STATUS_PENDING = process.env.STATUS_PENDING || "בטיפול";
const STATUS_COMPLETED = process.env.STATUS_COMPLETED || "בוצע";
const STATS_TAB = "סטטיסטיקות חודשיות";
// column names for stats (can be overridden via env if needed)
const DATE_COL = process.env.DATE_COL || "חותמת זמן";
const LOCATION_COL = process.env.LOCATION_COL || "מיקום התקלה";
const EMAIL_COL = process.env.EMAIL_COL || "כתובת אימייל";
const CONTENT_COL = process.env.CONTENT_COL || "תיאור התקלה";
const MESSAGE_COL = process.env.MESSAGE_COL || "מייל שנשלח";
const ignoredColumns = [EMAIL_COL, "מייל שנשלח", "_rowIndex"];

export default function Home() {
  const [activeTab, setActiveTab] = useState(STATUS_PENDING);
  const [tasks, setTasks] = useState([]);
  const [headers, setHeaders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [statusKey, setStatusKey] = useState("סטטוס");
  const [dateKey, setDateKey] = useState(DATE_COL);
  const [locationKey, setLocationKey] = useState(LOCATION_COL);
  const [selectedMonth, setSelectedMonth] = useState("all");
  const [collapsedMonths, setCollapsedMonths] = useState({});
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [emailMessage, setEmailMessage] = useState("");
  const [taskToComplete, setTaskToComplete] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [toast, setToast] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    fetchTasks();
  }, []);

  // toast system
  function showToast(message, type = "info") {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  }

  async function fetchTasks() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/sheet?spreadsheetId=${SPREADSHEET_ID}&sheetName=${SHEET_NAME}&colStart=A&colEnd=Z`
      );
      if (!res.ok) throw new Error(`שגיאה בטעינת הנתונים: ${res.status}`);
      const data = await res.json();
      const rawTasks = data.data || [];

      // normalize headers
      const allHeaders = rawTasks[0] ? Object.keys(rawTasks[0]) : [];
      const normalizedHeaders = allHeaders.map((h) =>
        h.trim().normalize("NFC")
      );

      // filter out ignored columns
      const filteredHeaders = normalizedHeaders.filter(
        (h) => !ignoredColumns.includes(h)
      );
      setHeaders(filteredHeaders);

      // normalize each task
      const normalizedTasks = rawTasks.map((task) => {
        const newTask = {};
        Object.entries(task).forEach(([key, value]) => {
          const normalizedKey = key.trim().normalize("NFC");
          newTask[normalizedKey] = value;
        });
        newTask._rowIndex = task._rowIndex; // keep row index from backend (unchanged)
        return newTask;
      });

      setTasks(normalizedTasks);

      // detect status column
      const detectedStatusKey =
        filteredHeaders.find((h) =>
          ["סטטוס", "סטאטוס", "status"].includes(h.toLowerCase())
        ) || "סטטוס";
      setStatusKey(detectedStatusKey);

      // detect date column: prefer explicit DATE_COL, then fallbacks
      let detectedDateKey = filteredHeaders.find((h) => h === DATE_COL) || null;
      if (!detectedDateKey) {
        const lowerHeaders = filteredHeaders.map((h) => h.toLowerCase());
        detectedDateKey =
          filteredHeaders[
            lowerHeaders.findIndex(
              (h) =>
                h.includes("תאריך") ||
                h.includes("date") ||
                h.includes("פתח") ||
                h.includes("פתיחה")
            )
          ] || null;
      }
      if (!detectedDateKey) {
        // fallback: find first header whose values look like DD/MM/YYYY (optionally with time)
        for (const header of filteredHeaders) {
          const sampleValues = normalizedTasks
            .map((t) => (t[header] || "").toString().trim())
            .filter(Boolean)
            .slice(0, 20);
          const dateLikeCount = sampleValues.filter((v) => {
            const datePart = v.split(" ")[0];
            return /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.test(datePart);
          }).length;
          if (sampleValues.length > 0 && dateLikeCount / sampleValues.length > 0.6) {
            detectedDateKey = header;
            break;
          }
        }
      }
      setDateKey(detectedDateKey);

      // detect location column: prefer explicit LOCATION_COL, then generic "מיקום"
      let detectedLocationKey =
        filteredHeaders.find((h) => h === LOCATION_COL) ||
        filteredHeaders.find((h) => h.includes("מיקום"));
      setLocationKey(detectedLocationKey || LOCATION_COL);
    } catch (err) {
      console.error(err);
      setError("שגיאה בטעינת המשימות");
    } finally {
      setLoading(false);
    }
  }

  async function requestDelete(task) {
    if (!confirm("האם אתה בטוח שברצונך למחוק משימה זו?")) return;
    setActionLoading(true);
    try {
      await fetch(
        `/api/sheet?spreadsheetId=${SPREADSHEET_ID}&sheetName=${SHEET_NAME}`,
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ rowIndex: task._rowIndex }),
        }
      );
      fetchTasks();
      showToast("המשימה נמחקה בהצלחה!", "success");
    } catch (err) {
      console.error(err);
      showToast("שגיאה במחיקת המשימה", "error");
    } finally {
      setActionLoading(false);
    }
  }

  function openCompleteModal(task) {
    setTaskToComplete(task);
    setEmailMessage("");
    setShowEmailModal(true);
  }

  async function handleCompleteTask() {
    if (!taskToComplete) return;
    const recipientEmail = taskToComplete[EMAIL_COL];
    if (!recipientEmail) {
      showToast("אין כתובת מייל עבור משימה זו!", "error");
      return;
    }
    setActionLoading(true);
    try {
      // send mail
      const res = await fetch("/api/sendMail", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          task: taskToComplete,
          message: emailMessage || "הבקשה שלך טופלה בהצלחה ✅",
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "שגיאה בשליחת המייל");

      // update task status in sheet
      await fetch(
        `/api/sheet?spreadsheetId=${SPREADSHEET_ID}&sheetName=${SHEET_NAME}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            rowIndex: taskToComplete._rowIndex,
            updates: {
              [statusKey]: STATUS_COMPLETED,
              [MESSAGE_COL]: emailMessage || "הבקשה שלך טופלה בהצלחה ✅",
            },
          }),
        }
      );

      setShowEmailModal(false);
      setTaskToComplete(null);
      setEmailMessage("");
      fetchTasks();
      showToast("המייל נשלח והסטטוס עודכן בהצלחה!", "success");
    } catch (err) {
      console.error(err);
      showToast("שגיאה: " + err.message, "error");
    } finally {
      setActionLoading(false);
    }
  }

  async function handleReopenTask(task) {
    if (!task) return;
    const recipientEmail = task[EMAIL_COL];
    if (!recipientEmail) {
      showToast("אין כתובת מייל עבור משימה זו!", "error");
      return;
    }

    setActionLoading(true);

    try {
      // send mail
      const res = await fetch("/api/sendMail", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          task,
          message: "הבעיה שפתחת נפתחה מחדש לצורך המשך טיפול",
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "שגיאה בשליחת המייל");

      // update task status in sheet
      await fetch(
        `/api/sheet?spreadsheetId=${SPREADSHEET_ID}&sheetName=${SHEET_NAME}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            rowIndex: task._rowIndex,
            updates: { [statusKey]: STATUS_PENDING },
          }),
        }
      );

      fetchTasks();
      showToast("המשימה נפתחה מחדש והמשתמש עודכן במייל!", "success");
    } catch (err) {
      console.error(err);
      showToast("שגיאה: " + err.message, "error");
    } finally {
      setActionLoading(false);
    }
  }

  const isStatsTab = activeTab === STATS_TAB;

  const filteredTasks = isStatsTab
    ? []
    : tasks
        .filter((task) => {
          const statusVal = (task[statusKey] ?? "").trim();
          if (activeTab === STATUS_PENDING)
            return !statusVal || statusVal === STATUS_PENDING;
          return statusVal === activeTab;
        })
        .filter((task) => {
          if (!searchTerm.trim()) return true;
          const lowerSearch = searchTerm.toLowerCase();
          return headers.some((h) =>
            (task[h] ?? "").toString().toLowerCase().includes(lowerSearch)
          );
        });

  function buildMonthlyStats() {
    if (!dateKey || !locationKey) return null;

    const statsByMonth = {};

    tasks.forEach((task) => {
      const rawDate = (task[dateKey] || "").toString().trim();
      // Many rows look like "10/09/2025 10:17:50" – we care only about the date part
      const datePart = rawDate.split(" ")[0];
      const match = datePart.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
      if (!match) return;

      let [, , mm, yy] = match;
      let yearNum = parseInt(yy, 10);
      if (yy.length === 2) {
        yearNum += 2000;
      }
      const monthNum = parseInt(mm, 10);
      if (Number.isNaN(monthNum) || Number.isNaN(yearNum)) return;

      const monthKey = `${String(monthNum).padStart(2, "0")}/${yearNum}`;

      if (!statsByMonth[monthKey]) {
        statsByMonth[monthKey] = {
          total: 0,
          pending: 0,
          completed: 0,
          locations: {},
        };
      }

      const statusVal = (task[statusKey] || "").toString().trim();
      const locationVal = (task[locationKey] || "לא צוין").toString().trim() || "לא צוין";

      statsByMonth[monthKey].total += 1;
      if (!statusVal || statusVal === STATUS_PENDING) {
        statsByMonth[monthKey].pending += 1;
      } else if (statusVal === STATUS_COMPLETED) {
        statsByMonth[monthKey].completed += 1;
      }

      if (!statsByMonth[monthKey].locations[locationVal]) {
        statsByMonth[monthKey].locations[locationVal] = 0;
      }
      statsByMonth[monthKey].locations[locationVal] += 1;
    });

    const months = Object.keys(statsByMonth).sort((a, b) => {
      const [ma, ya] = a.split("/").map(Number);
      const [mb, yb] = b.split("/").map(Number);
      if (ya === yb) return mb - ma;
      return yb - ya;
    });

    return months.map((month) => ({
      month,
      ...statsByMonth[month],
    }));
  }

  const monthlyStats = buildMonthlyStats();
  const availableMonths = monthlyStats ? monthlyStats.map((m) => m.month) : [];
  const visibleStats =
    !monthlyStats || monthlyStats.length === 0
      ? []
      : monthlyStats.filter(
          (m) => selectedMonth === "all" || m.month === selectedMonth
        );

  function toggleMonthCollapse(month) {
    setCollapsedMonths((prev) => ({
      ...prev,
      [month]: !prev[month],
    }));
  }

  function handlePrintCurrentView() {
    if (typeof window !== "undefined") {
      window.print();
    }
  }

  return (
    <main
      dir="rtl"
      className="h-screen flex flex-col bg-gray-100 font-varela text-gray-900"
    >
      {/* header */}
      <header className="bg-[#2c3e50] text-white py-4 px-8 shadow-md">
        <h1 className="text-2xl font-bold text-center">
          ממשק ניהול משימות -{" "}
          {process.env.NEXT_PUBLIC_DEPARTMENT_NAME || "מחשוב"}
        </h1>
      </header>

      {/* tabs, search, refresh */}
      <div className="flex flex-col md:flex-row items-center justify-between bg-gray-200 border-b border-gray-300 px-4 py-2 gap-2">
        <nav className="flex gap-2">
          {[STATUS_PENDING, STATUS_COMPLETED, STATS_TAB].map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-6 py-2 text-sm transition ${
                activeTab === tab
                  ? "bg-white font-bold border-b-2 border-[#2c3e50] text-gray-900"
                  : "text-gray-600 hover:bg-gray-300"
              }`}
            >
              {tab}
            </button>
          ))}
        </nav>
        <div className="flex gap-2 items-center">
          {isStatsTab && monthlyStats && monthlyStats.length > 0 && (
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="px-2 py-1 border border-gray-300 rounded text-sm bg-white"
            >
              <option value="all">כל החודשים</option>
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          )}
          {!isStatsTab && (
            <input
              type="text"
              placeholder="חפש בכל השדות..."
              className="px-3 py-1 rounded border border-gray-300 text-sm"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          )}
          <button
            onClick={fetchTasks}
            className="px-3 py-1 bg-blue-600 text-white rounded hover:bg-blue-700 text-sm"
          >
            רענן
          </button>
          <button
            onClick={handlePrintCurrentView}
            className="px-3 py-1 bg-green-600 text-white rounded hover:bg-green-700 text-sm"
          >
            {isStatsTab ? "הדפס סטטיסטיקות" : "הדפס בקשות"}
          </button>
        </div>
      </div>

      {/* content */}
      <div className="flex-1 overflow-y-auto p-6">
        {loading ? (
          <p className="text-center text-gray-600">טוען משימות...</p>
        ) : error ? (
          <p className="text-center text-red-500">{error}</p>
        ) : isStatsTab ? (
          !dateKey || !locationKey ? (
            <p className="text-center text-gray-500 text-lg mt-8">
              לא נמצאו עמודות תאריך או מיקום ליצירת סטטיסטיקות חודשיות.
            </p>
          ) : !monthlyStats || monthlyStats.length === 0 ? (
            <p className="text-center text-gray-500 text-lg mt-8">
              אין נתונים להצגת סטטיסטיקות חודשיות.
            </p>
          ) : visibleStats.length === 0 ? (
            <p className="text-center text-gray-500 text-lg mt-8">
              אין נתונים עבור החודש שנבחר.
            </p>
          ) : (
            <div className="space-y-6">
              {visibleStats.map((m) => (
                <div
                  key={m.month}
                  className="bg-white rounded-lg shadow p-4 border border-gray-200"
                >
                  <button
                    type="button"
                    onClick={() => toggleMonthCollapse(m.month)}
                    className="w-full flex flex-col md:flex-row md:items-center md:justify-between gap-3 border-b pb-3 mb-3 text-right cursor-pointer hover:bg-gray-50"
                  >
                    <div>
                      <h2 className="text-lg font-bold text-gray-800">
                        חודש {m.month}{" "}
                        <span className="text-sm text-gray-500">
                          {collapsedMonths[m.month] ? "‏(פתיחה)" : "‏(סגירה)"}
                        </span>
                      </h2>
                      <p className="text-sm text-gray-500">
                        סטטיסטיקות בקשות לפי חודש ומיקום התקלה.
                      </p>
                    </div>
                    <div className="flex gap-3 text-sm">
                      <span className="px-3 py-1 rounded-full bg-blue-100 text-blue-800 font-semibold">
                        סה&quot;כ בקשות: {m.total}
                      </span>
                      <span className="px-3 py-1 rounded-full bg-yellow-100 text-yellow-800 font-semibold">
                        בטיפול: {m.pending}
                      </span>
                      <span className="px-3 py-1 rounded-full bg-green-100 text-green-800 font-semibold">
                        בוצע: {m.completed}
                      </span>
                    </div>
                  </button>

                  {!collapsedMonths[m.month] && (
                    <>
                      {/* location breakdown table */}
                      <div className="overflow-x-auto mb-4">
                        <table className="min-w-full text-right border-collapse">
                          <thead>
                            <tr className="bg-gray-100 border-b border-gray-300">
                              <th className="px-4 py-2 text-sm font-semibold text-gray-800 border border-gray-200">
                                מיקום התקלה
                              </th>
                              <th className="px-4 py-2 text-sm font-semibold text-gray-800 border border-gray-200">
                                מספר בקשות
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {Object.entries(m.locations).map(
                              ([loc, count], idx) => (
                                <tr
                                  key={loc}
                                  className={`${
                                    idx % 2 === 0 ? "bg-white" : "bg-gray-50"
                                  }`}
                                >
                                  <td className="px-4 py-2 border border-gray-200 text-sm">
                                    {loc}
                                  </td>
                                  <td className="px-4 py-2 border border-gray-200 text-sm">
                                    {count}
                                  </td>
                                </tr>
                              )
                            )}
                          </tbody>
                        </table>
                      </div>

                      {/* bar chart for locations in this month */}
                      <div>
                        <h3 className="text-sm font-semibold text-gray-700 mb-2">
                          גרף בקשות לפי מיקום בחודש זה
                        </h3>
                        {Object.keys(m.locations).length === 0 ? (
                          <p className="text-sm text-gray-500">
                            אין נתונים להצגת גרף מיקומים.
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {(() => {
                              const entries = Object.entries(m.locations);
                              const maxVal = Math.max(
                                ...entries.map(([, v]) => v)
                              );

                              return entries.map(([loc, count]) => (
                                <div
                                  key={loc}
                                  className="flex items-center gap-2"
                                >
                                  <span className="text-xs text-gray-700 whitespace-nowrap">
                                    {loc}
                                  </span>
                                  <div className="flex-1 bg-gray-100 rounded-full h-3 overflow-hidden">
                                    <div
                                      className="h-3 rounded-full bg-gradient-to-l from-blue-500 to-blue-300"
                                      style={{
                                        width: `${(count / maxVal) * 100 || 0}%`,
                                      }}
                                    ></div>
                                  </div>
                                  <span className="text-xs text-gray-600 w-8 text-left">
                                    {count}
                                  </span>
                                </div>
                              ));
                            })()}
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          )
        ) : filteredTasks.length === 0 ? (
          <p className="text-center text-gray-500 text-lg mt-8">
            אין משימות בקטגוריה "{activeTab}"
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg shadow bg-white">
            <table className="w-full border-collapse text-right">
              <thead>
                <tr className="bg-gray-100 border-b border-gray-300">
                  {headers.map((header) => (
                    <th
                      key={header}
                      className="px-4 py-3 text-sm font-semibold text-gray-800 border border-gray-200"
                    >
                      {header}
                    </th>
                  ))}
                  <th className="px-4 py-3 text-sm font-semibold text-gray-800">
                    פעולות
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredTasks.map((task, idx) => (
                  <tr
                    key={idx}
                    className={`hover:bg-blue-50 transition-colors ${
                      idx % 2 === 0 ? "bg-white" : "bg-gray-50"
                    }`}
                  >
                    {headers.map((header) => (
                      <td
                        key={header}
                        className="px-4 py-2 border border-gray-200 text-sm"
                      >
                        {header === statusKey
                          ? (task[header] && task[header].trim()) || "בטיפול"
                          : task[header] || "-"}
                      </td>
                    ))}
                    <td className="px-4 py-2 flex gap-2 justify-center">
                      {task[statusKey] !== STATUS_COMPLETED && (
                        <button
                          onClick={() => openCompleteModal(task)}
                          className="px-3 py-1 bg-green-500 text-white text-sm rounded hover:bg-green-600"
                        >
                          בוצע
                        </button>
                      )}

                      {task[statusKey] === STATUS_COMPLETED && (
                        <button
                          onClick={() => handleReopenTask(task)}
                          className="px-3 py-1 bg-yellow-500 text-white text-sm rounded hover:bg-yellow-600"
                        >
                          פתח מחדש
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* email modal */}
      {showEmailModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-lg w-96 max-w-full overflow-hidden animate-fadeIn">
            <h2 className="bg-[#2c3e50] text-white text-lg font-bold text-center py-3">
              שליחת מייל לפני סיום -{" "}
              {process.env.NEXT_PUBLIC_DEPARTMENT_NAME || "מחשוב"}
            </h2>
            <div className="p-4">
              <textarea
                value={emailMessage}
                onChange={(e) => setEmailMessage(e.target.value)}
                placeholder="כתוב כאן את תוכן המייל..."
                className="w-full border rounded-lg p-2 mb-3 text-sm resize-none"
                rows={4}
              />
              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setShowEmailModal(false)}
                  className="px-4 py-2 bg-gray-300 rounded-lg hover:bg-gray-400"
                >
                  ביטול
                </button>
                <button
                  onClick={handleCompleteTask}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                >
                  שלח וסיים
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* toast and loading spinner */}
      {toast && (
        <div
          className={`fixed bottom-4 left-1/2 -translate-x-1/2 px-6 py-3 rounded shadow-lg text-white font-semibold ${
            toast.type === "success"
              ? "bg-green-500"
              : toast.type === "error"
              ? "bg-red-500"
              : "bg-gray-800"
          }`}
        >
          {toast.message}
        </div>
      )}

      {actionLoading && (
        <div className="fixed inset-0 flex items-center justify-center bg-black bg-opacity-30 z-50">
          <div className="w-12 h-12 border-4 border-blue-500 border-dashed rounded-full animate-spin"></div>
        </div>
      )}

      <style jsx global>{`
        @import url("https://fonts.googleapis.com/css2?family=Varela+Round&display=swap");
        body {
          font-family: "Varela Round", sans-serif;
        }
        @keyframes fadeIn {
          from {
            opacity: 0;
            transform: scale(0.95);
          }
          to {
            opacity: 1;
            transform: scale(1);
          }
        }
        .animate-fadeIn {
          animation: fadeIn 0.3s ease;
        }
      `}</style>
    </main>
  );
}
