(() => {
        "use strict";
        const KEY = "aurevia_savings_v1";
        const $ = (id) => document.getElementById(id);
        let state = { plans: [], entries: [], theme: "light", monthlyGoal: 0 },
          calendarPlan = null,
          calDate = new Date();
        const today = () => {
          const d = new Date();
          return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        };
        const uid = () =>
          Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
        const fmt = (n, c = "Rs.") =>
          `${c} ${Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
        const esc = (s) =>
          String(s ?? "").replace(
            /[&<>"']/g,
            (c) =>
              ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;",
              })[c],
          );
        const save = () => {
          try {
            localStorage.setItem(KEY, JSON.stringify(state));
          } catch (e) {
            toast("Could not save. Browser storage may be full.");
          }
        };
        const load = () => {
          try {
            const x = JSON.parse(localStorage.getItem(KEY));
            if (x && Array.isArray(x.plans) && Array.isArray(x.entries))
              state = {
                plans: x.plans,
                entries: x.entries,
                theme: x.theme || "light",
                monthlyGoal: Number(x.monthlyGoal) || 0,
              };
          } catch (e) {}
        };
        function toast(msg) {
          $("toast").textContent = msg;
          $("toast").classList.add("show");
          setTimeout(() => $("toast").classList.remove("show"), 2400);
        }
        function planAmount(p, index) {
          return Math.min(
            Number(p.startAmount) + Number(p.increase) * index,
            Number(p.maxAmount) || Infinity,
          );
        }
        function dateAt(p, index) {
          let d = new Date(p.startDate + "T12:00:00");
          if (p.frequency === "daily") d.setDate(d.getDate() + index);
          else if (p.frequency === "weekly") d.setDate(d.getDate() + index * 7);
          else d.setMonth(d.getMonth() + index);
          return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        }
        function planStats(p) {
          let es = state.entries.filter((e) => e.planId === p.id);
          let saved = es.reduce((s, e) => s + Number(e.amount), 0);
          let target = Number(p.target) || 0;
          let expected = Array.from(
            { length: Math.min(Number(p.duration), 5000) },
            (_, i) => planAmount(p, i),
          ).reduce((a, b) => a + b, 0);
          let pct = target
            ? Math.min(100, (saved / target) * 100)
            : Math.min(100, expected ? (saved / expected) * 100 : 0);
          return { saved, count: es.length, target, expected, pct };
        }
        function render() {
          document.documentElement.dataset.theme = state.theme;
          $("themeBtn").textContent = state.theme === "dark" ? "☀" : "☾";
          $("todayText").textContent = new Date().toLocaleDateString(
            undefined,
            { weekday: "long", day: "numeric", month: "long", year: "numeric" },
          );
          const total = state.entries.reduce((s, e) => s + Number(e.amount), 0),
            active = state.plans.filter((p) => !p.paused).length;
          $("totalSaved").textContent = fmt(total);
          $("activePlans").textContent = active;
          $("planCountNote").textContent =
            `${state.plans.length} plans created`;
          $("completedCount").textContent = state.entries.length;
          const targetSum = state.plans.reduce(
            (s, p) => s + (Number(p.target) || planStats(p).expected),
            0,
          );
          $("overallProgress").textContent =
            (targetSum ? Math.min(100, (total / targetSum) * 100) : 0).toFixed(
              1,
            ) + "%";
          $("plansList").innerHTML = state.plans.length
            ? state.plans
                .map((p) => {
                  let st = planStats(p),
                    pct = st.pct.toFixed(1);
                  return `<article class="plan"><div class="plan-top"><div class="plan-title"><span class="dot" style="background:${esc(p.color)}"></span><div><h3>${esc(p.name)}</h3><small>${p.frequency[0].toUpperCase() + p.frequency.slice(1)} · Starts ${esc(p.startDate)} ${p.paused ? "· Paused" : ""}</small></div></div><div class="plan-amount">${fmt(st.saved, p.currency)}</div></div><div class="progress"><span style="width:${pct}%;background:${esc(p.color)}"></span></div><div class="plan-foot"><span>${st.count} entries · ${pct}% progress</span><span>${st.target ? `Target ${fmt(st.target, p.currency)}` : `Plan ${fmt(st.expected, p.currency)}`}</span></div><div class="plan-actions"><button class="mini complete" data-action="calendar" data-id="${p.id}">Open calendar</button><button class="mini" data-action="add" data-id="${p.id}">＋ Add entry</button><button class="mini" data-action="edit" data-id="${p.id}">Edit</button><button class="mini" data-action="pause" data-id="${p.id}">${p.paused ? "Resume" : "Pause"}</button><button class="mini" data-action="delete" data-id="${p.id}">Delete</button></div></article>`;
                })
                .join("")
            : '<div class="empty"><b>Your first goal begins here.</b>Create a savings plan to start tracking your progress.</div>';
          const filter = $("historyFilter"),
            old = filter.value;
          filter.innerHTML =
            '<option value="all">All plans</option>' +
            state.plans
              .map((p) => `<option value="${p.id}">${esc(p.name)}</option>`)
              .join("");
          filter.value = [...filter.options].some((o) => o.value === old)
            ? old
            : "all";
          renderHistory();
          renderMonth();
          renderSavingsChart();
          renderInsights();
        }
        function renderHistory() {
          let q = $("historySearch").value.toLowerCase(),
            f = $("historyFilter").value;
          let arr = state.entries
            .filter(
              (e) =>
                (f === "all" || e.planId === f) &&
                `${e.date} ${e.note || ""} ${state.plans.find((p) => p.id === e.planId)?.name || ""}`
                  .toLowerCase()
                  .includes(q),
            )
            .sort(
              (a, b) =>
                b.date.localeCompare(a.date) || b.createdAt - a.createdAt,
            );
          $("historyBody").innerHTML = arr.length
            ? arr
                .map((e) => {
                  let p = state.plans.find((p) => p.id === e.planId);
                  return `<tr><td>${esc(e.date)}</td><td>${esc(p?.name || "Deleted plan")}</td><td class="amount">${fmt(e.amount, p?.currency || "Rs.")}</td><td><span class="status">Saved</span></td><td><button class="mini" data-remove="${e.id}">Undo</button></td></tr>`;
                })
                .join("")
            : '<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:25px">No matching entries yet.</td></tr>';
          $("historySummary").textContent =
            `Showing ${arr.length} of ${state.entries.length} saved entries.`;
        }
        function renderInsights() {
          const validDates = [
            ...new Set(state.entries.map((e) => e.date)),
          ].sort();
          let streak = 0,
            cursor = new Date(today() + "T12:00:00");
          const dateKey = (d) =>
            `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
          if (!validDates.includes(dateKey(cursor)))
            cursor.setDate(cursor.getDate() - 1);
          while (validDates.includes(dateKey(cursor)) && streak < 5000) {
            streak++;
            cursor.setDate(cursor.getDate() - 1);
          }
          const now = new Date(),
            year = now.getFullYear();
          const yearEntries = state.entries.filter(
            (e) => Number(e.date.slice(0, 4)) === year,
          );
          const yearTotal = yearEntries.reduce(
            (a, e) => a + Number(e.amount || 0),
            0,
          );
          const average = state.entries.length
            ? state.entries.reduce((a, e) => a + Number(e.amount || 0), 0) /
              state.entries.length
            : 0;
          const perDate = {};
          state.entries.forEach(
            (e) =>
              (perDate[e.date] =
                (perDate[e.date] || 0) + Number(e.amount || 0)),
          );
          const best = Object.entries(perDate).sort((a, b) => b[1] - a[1])[0];
          $("streakValue").textContent =
            `${streak} ${streak === 1 ? "day" : "days"}`;
          $("yearSaved").textContent = fmt(yearTotal);
          $("averageEntry").textContent = fmt(average);
          $("bestDay").textContent = best
            ? `${fmt(best[1])} · ${best[0]}`
            : "—";
          const total = state.entries.reduce(
            (a, e) => a + Number(e.amount || 0),
            0,
          );
          const badges = [
            { n: "First step", ok: state.entries.length >= 1 },
            { n: "7 entries", ok: state.entries.length >= 7 },
            { n: "30 entries", ok: state.entries.length >= 30 },
            { n: "10K saved", ok: total >= 10000 },
            { n: "50K saved", ok: total >= 50000 },
            { n: "100K saved", ok: total >= 100000 },
            { n: "7-day streak", ok: streak >= 7 },
          ];
          $("milestones").innerHTML = badges
            .map(
              (b) =>
                `<span class="milestone ${b.ok ? "unlocked" : ""}">${b.ok ? "✦" : "◇"} ${b.n}</span>`,
            )
            .join("");
          $("monthlyGoalInput").value = state.monthlyGoal || "";
          const month = now.getMonth(),
            monthTotal = state.entries
              .filter((e) => {
                const d = new Date(e.date + "T12:00:00");
                return d.getMonth() === month && d.getFullYear() === year;
              })
              .reduce((a, e) => a + Number(e.amount || 0), 0);
          $("monthlyGoalStatus").textContent = state.monthlyGoal
            ? `${fmt(monthTotal)} of ${fmt(state.monthlyGoal)} this month · ${Math.min(100, (monthTotal / state.monthlyGoal) * 100).toFixed(1)}% complete`
            : "No monthly goal set.";
        }
        function updateCalculator() {
          const target = Number($("calcTarget").value),
            days = Number($("calcDays").value);
          $("calcResult").textContent =
            target > 0 && days > 0
              ? `You need to save approximately ${fmt(target / days)} each day for ${days} days to reach ${fmt(target)}.`
              : "Enter a target and timeframe to see your daily saving estimate.";
        }
        function renderSavingsChart() {
          const svg = $("savingsChart");
          const entries = [...state.entries].sort((a, b) =>
            a.date.localeCompare(b.date),
          );
          const target = state.plans.reduce(
            (sum, p) => sum + (Number(p.target) || planStats(p).expected),
            0,
          );
          const daily = [];
          let running = 0;
          entries.forEach((entry) => {
            running += Number(entry.amount || 0);
            const last = daily[daily.length - 1];
            if (last && last.date === entry.date) last.total = running;
            else daily.push({ date: entry.date, total: running });
          });

          const current = running;
          const max = Math.max(target, current, 1) * 1.12;
          const left = 58,
            right = 670,
            top = 24,
            bottom = 178;
          const x = (i) =>
            daily.length <= 1
              ? (left + right) / 2
              : left + ((right - left) * i) / (daily.length - 1);
          const y = (value) => bottom - (value / max) * (bottom - top);
          const money = (value) => Math.round(value).toLocaleString();
          let markup = "";

          for (let i = 0; i <= 4; i++) {
            const value = (max * (4 - i)) / 4;
            const yy = y(value);
            markup += `<line class="gridline" x1="${left}" y1="${yy}" x2="${right}" y2="${yy}"/>`;
            markup += `<text x="${left - 10}" y="${yy + 4}" text-anchor="end">${money(value)}</text>`;
          }

          if (target > 0) {
            const targetY = y(target);
            markup += `<line class="targetline" x1="${left}" y1="${targetY}" x2="${right}" y2="${targetY}"/>`;
            markup += `<text class="targetlabel" x="${right}" y="${Math.max(top + 11, targetY - 7)}" text-anchor="end">Target ${money(target)}</text>`;
          }

          if (daily.length) {
            const points = daily
              .map((item, i) => `${x(i)},${y(item.total)}`)
              .join(" ");
            const firstX = x(0),
              lastX = x(daily.length - 1);
            const area = `${firstX},${bottom} ${points} ${lastX},${bottom}`;
            markup += `<polygon class="chartarea" points="${area}"/>`;
            markup += `<polyline class="trendline" points="${points}"/>`;
            daily.forEach((item, i) => {
              markup += `<circle class="trendpoint" cx="${x(i)}" cy="${y(item.total)}" r="4"><title>${item.date}: ${money(item.total)} saved in total</title></circle>`;
            });
            const first = daily[0].date;
            const last = daily[daily.length - 1].date;
            markup += `<text x="${left}" y="210" text-anchor="start">${first}</text>`;
            markup += `<text x="${right}" y="210" text-anchor="end">${last}</text>`;
          } else {
            markup += `<text x="364" y="105" text-anchor="middle">Add a saving entry to see your daily progress</text>`;
          }
          svg.innerHTML = markup;
          $("chartSummary").textContent =
            target > 0
              ? `${money(current)} saved of ${money(target)} target · ${Math.min(100, (current / target) * 100).toFixed(1)}% complete.`
              : `${money(current)} saved so far. Set a target on your savings plans to see the target line.`;
        }
        function renderMonth() {
          let d = new Date(),
            m = d.getMonth(),
            y = d.getFullYear(),
            a = state.entries.filter((e) => {
              let x = new Date(e.date + "T12:00:00");
              return x.getMonth() === m && x.getFullYear() === y;
            });
          let n = a.reduce((s, e) => s + Number(e.amount), 0);
          $("monthLabel").textContent = d.toLocaleDateString(undefined, {
            month: "long",
            year: "numeric",
          });
          $("monthTotal").textContent = fmt(n);
          $("monthEntries").textContent = `${a.length} entries`;
          $("monthBar").style.width = Math.min(100, (n / 10000) * 100) + "%";
        }
        function openPlan(p) {
          $("planId").value = p?.id || "";
          $("modalTitle").textContent = p
            ? "Edit savings plan"
            : "Create a savings plan";
          $("pName").value = p?.name || "";
          $("pCurrency").value = p?.currency || "Rs.";
          $("pFrequency").value = p?.frequency || "daily";
          $("pStart").value = p?.startAmount ?? 50;
          $("pIncrease").value = p?.increase ?? 10;
          $("pMax").value = p?.maxAmount ?? 300;
          $("pDuration").value = p?.duration ?? 365;
          $("pDate").value = p?.startDate || "2027-01-01";
          $("pTarget").value = p?.target || "";
          $("pColor").value = p?.color || "#b18b55";
          show("planModal");
        }
        function show(id) {
          $(id).classList.add("show");
        }
        function hide(id) {
          $(id).classList.remove("show");
        }
        function openEntry(planId) {
          if (!state.plans.length) {
            toast("Create a plan first.");
            return;
          }
          let p = state.plans.find((x) => x.id === planId) || state.plans[0];
          $("entryPlan").innerHTML = state.plans
            .map((x) => `<option value="${x.id}">${esc(x.name)}</option>`)
            .join("");
          $("entryPlan").value = p.id;
          $("entryDate").value = today();
          $("entryAmount").value = planAmount(
            p,
            Math.max(
              0,
              Math.floor(
                (new Date(today() + "T12:00:00") -
                  new Date(p.startDate + "T12:00:00")) /
                  (86400000 *
                    (p.frequency === "daily"
                      ? 1
                      : p.frequency === "weekly"
                        ? 7
                        : 30.4375)),
              ),
            ),
          );
          $("entryNote").value = "";
          show("addModal");
        }
        function openCalendar(p) {
          calendarPlan = p;
          calDate = new Date(p.startDate + "T12:00:00");
          renderCalendar();
          show("calendarModal");
        }
        function renderCalendar() {
          if (!calendarPlan) return;
          let p = calendarPlan;
          let y = calDate.getFullYear(),
            m = calDate.getMonth(),
            first = new Date(y, m, 1).getDay(),
            days = new Date(y, m + 1, 0).getDate();
          $("calTitle").textContent = p.name;
          $("calSub").textContent =
            "Tap any scheduled date to toggle its saved status.";
          $("calMonth").textContent = calDate.toLocaleDateString(undefined, {
            month: "long",
            year: "numeric",
          });
          let out = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
            .map((x) => `<div class="dayhead">${x}</div>`)
            .join("");
          for (let i = 0; i < first; i++)
            out += '<div class="day blank"></div>';
          for (let day = 1; day <= days; day++) {
            let date = `${y}-${String(m + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
              idx = -1;
            for (let k = 0; k < Math.min(p.duration, 5000); k++) {
              if (dateAt(p, k) === date) {
                idx = k;
                break;
              }
            }
            let e = state.entries.find(
                (x) => x.planId === p.id && x.date === date,
              ),
              cls = (e ? "done " : "") + (date === today() ? "today" : "");
            out += `<button class="day ${cls}" data-date="${date}" ${idx < 0 ? "disabled" : ""} title="${idx >= 0 ? fmt(planAmount(p, idx), p.currency) : "Not a scheduled date"}"><b>${day}</b>${e ? "✓" : idx >= 0 ? fmt(planAmount(p, idx), p.currency).replace(p.currency, "").trim() : "·"}</button>`;
          }
          $("calendarGrid").innerHTML = out;
        }
        $("newPlanBtn").onclick = () => openPlan();
        $("quickAddBtn").onclick = () => openEntry();
        $("themeBtn").onclick = () => {
          state.theme = state.theme === "dark" ? "light" : "dark";
          save();
          render();
        };
        $("planForm").onsubmit = (e) => {
          e.preventDefault();
          let id = $("planId").value,
            p = {
              id: id || uid(),
              name: $("pName").value.trim(),
              currency: $("pCurrency").value,
              frequency: $("pFrequency").value,
              startAmount: Number($("pStart").value),
              increase: Number($("pIncrease").value),
              maxAmount: Number($("pMax").value),
              duration: Number($("pDuration").value),
              startDate: $("pDate").value,
              target: Number($("pTarget").value) || 0,
              color: $("pColor").value,
              paused: false,
            };
          if (
            !p.name ||
            !p.startDate ||
            p.startAmount < 0 ||
            p.increase < 0 ||
            p.maxAmount <= 0 ||
            p.duration < 1
          ) {
            toast("Please check the plan details.");
            return;
          }
          if (id) {
            let old = state.plans.find((x) => x.id === id);
            p.paused = old?.paused || false;
            state.plans = state.plans.map((x) => (x.id === id ? p : x));
          } else state.plans.push(p);
          save();
          render();
          hide("planModal");
          toast(id ? "Plan updated" : "Plan created successfully");
        };
        $("entryForm").onsubmit = (e) => {
          e.preventDefault();
          let pid = $("entryPlan").value,
            date = $("entryDate").value,
            amount = Number($("entryAmount").value);
          if (!pid || !date || amount <= 0) {
            toast("Enter a valid date and amount.");
            return;
          }
          let existing = state.entries.find(
            (x) => x.planId === pid && x.date === date,
          );
          if (existing) {
            existing.amount = amount;
            existing.note = $("entryNote").value.trim();
            existing.createdAt = Date.now();
            toast("Entry updated");
          } else {
            state.entries.push({
              id: uid(),
              planId: pid,
              date,
              amount,
              note: $("entryNote").value.trim(),
              createdAt: Date.now(),
            });
            toast("Saving entry recorded");
          }
          save();
          render();
          hide("addModal");
        };
        $("plansList").onclick = (e) => {
          let b = e.target.closest("[data-action]");
          if (!b) return;
          let p = state.plans.find((x) => x.id === b.dataset.id);
          if (!p) return;
          switch (b.dataset.action) {
            case "calendar":
              openCalendar(p);
              break;
            case "add":
              openEntry(p.id);
              break;
            case "edit":
              openPlan(p);
              break;
            case "pause":
              p.paused = !p.paused;
              save();
              render();
              toast(p.paused ? "Plan paused" : "Plan resumed");
              break;
            case "delete":
              if (
                confirm(
                  `Delete "${p.name}"? Its saved entries will also be deleted.`,
                )
              ) {
                state.plans = state.plans.filter((x) => x.id !== p.id);
                state.entries = state.entries.filter((x) => x.planId !== p.id);
                save();
                render();
                toast("Plan deleted");
              }
          }
        };
        $("calendarGrid").onclick = (e) => {
          let b = e.target.closest("[data-date]");
          if (!b || b.disabled) return;
          let p = calendarPlan,
            date = b.dataset.date,
            idx = 0;
          while (idx < Math.min(p.duration, 5000) && dateAt(p, idx) !== date)
            idx++;
          let existing = state.entries.find(
            (x) => x.planId === p.id && x.date === date,
          );
          if (existing) {
            state.entries = state.entries.filter((x) => x.id !== existing.id);
            toast("Entry undone");
          } else {
            state.entries.push({
              id: uid(),
              planId: p.id,
              date,
              amount: planAmount(p, idx),
              note: "",
              createdAt: Date.now(),
            });
            toast("Day marked as saved");
          }
          save();
          render();
          renderCalendar();
        };
        $("prevMonth").onclick = () => {
          calDate.setMonth(calDate.getMonth() - 1);
          renderCalendar();
        };
        $("nextMonth").onclick = () => {
          calDate.setMonth(calDate.getMonth() + 1);
          renderCalendar();
        };
        $("historyBody").onclick = (e) => {
          let b = e.target.closest("[data-remove]");
          if (!b) return;
          if (confirm("Undo this saved entry?")) {
            state.entries = state.entries.filter(
              (x) => x.id !== b.dataset.remove,
            );
            save();
            render();
            toast("Entry removed");
          }
        };
        $("historySearch").oninput = renderHistory;
        $("historyFilter").onchange = renderHistory;
        document
          .querySelectorAll("[data-close]")
          .forEach((b) => (b.onclick = () => hide(b.dataset.close)));
        document.querySelectorAll(".modalback").forEach((m) =>
          m.addEventListener("click", (e) => {
            if (e.target === m) hide(m.id);
          }),
        );
        $("exportBtn").onclick = () => {
  show("statementModal");
};

$("downloadStatement").onclick = () => {
  const period = $("statementPeriod").value;
  const format = $("statementFormat").value;

  const now = new Date();
  const endDate = today();
  let startDate = new Date(now);

  if (period === "weekly") {
    const day = startDate.getDay();
    startDate.setDate(startDate.getDate() - (day === 0 ? 6 : day - 1));
  } else if (period === "monthly") {
    startDate = new Date(now.getFullYear(), now.getMonth(), 1);
  } else {
    startDate = new Date(now.getFullYear(), 0, 1);
  }

  const start = [
    startDate.getFullYear(),
    String(startDate.getMonth() + 1).padStart(2, "0"),
    String(startDate.getDate()).padStart(2, "0")
  ].join("-");

  const entries = state.entries
    .filter(e => e.date >= start && e.date <= endDate)
    .sort((a, b) => a.date.localeCompare(b.date));

  const records = entries.map(e => {
    const plan = state.plans.find(p => p.id === e.planId);
    return {
      date: e.date,
      plan: plan ? plan.name : "Deleted plan",
      amount: Number(e.amount) || 0,
      currency: plan ? plan.currency : "Rs.",
      note: e.note || ""
    };
  });

  if (!records.length) {
    toast("No savings records found for this period.");
    return;
  }

  const totals = {};
  records.forEach(r => {
    totals[r.currency] = (totals[r.currency] || 0) + r.amount;
  });

  const periodName =
    period.charAt(0).toUpperCase() + period.slice(1);

  if (format === "csv") {
    const rows = [
      ["AUREVIA SAVINGS STATEMENT"],
      ["Period", periodName],
      ["From", start],
      ["To", endDate],
      [],
      ["Date", "Plan", "Amount", "Currency", "Note"],
      ...records.map(r => [
        r.date, r.plan, r.amount, r.currency, r.note
      ]),
      [],
      ["TOTALS"],
      ...Object.entries(totals).map(([currency, total]) => [
        currency, total
      ])
    ];

    const csv = "\uFEFF" + rows.map(row =>
      row.map(value =>
        '"' + String(value ?? "").replace(/"/g, '""') + '"'
      ).join(",")
    ).join("\r\n");

    download(
      new Blob([csv], { type: "text/csv;charset=utf-8;" }),
      `aurevia-${period}-statement.csv`
    );

    hide("statementModal");
    toast("Statement downloaded successfully.");
    return;
  }

  const printWindow = window.open("", "_blank");

  if (!printWindow) {
    toast("Please allow pop-ups to download the PDF.");
    return;
  }

  const tableRows = records.map(r => `
    <tr>
      <td>${esc(r.date)}</td>
      <td>${esc(r.plan)}</td>
      <td>${esc(r.currency)} ${r.amount.toLocaleString()}</td>
      <td>${esc(r.note)}</td>
    </tr>
  `).join("");

  const totalRows = Object.entries(totals).map(([currency, total]) => `
    <tr>
      <th>${esc(currency)} Total</th>
      <th colspan="3">${esc(currency)} ${total.toLocaleString()}</th>
    </tr>
  `).join("");

  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>AUREVIA ${periodName} Statement</title>
      <style>
        body {
          font-family: Arial, sans-serif;
          padding: 35px;
          color: #222;
        }
        h1 { margin-bottom: 5px; }
        .sub { color: #777; margin-bottom: 25px; }
        table {
          width: 100%;
          border-collapse: collapse;
          margin-top: 20px;
        }
        th, td {
          border: 1px solid #ddd;
          padding: 11px;
          text-align: left;
          font-size: 13px;
        }
        th { background: #f3eee7; }
        .total { margin-top: 25px; }
        @media print {
          body { padding: 10px; }
        }
      </style>
    </head>
    <body>
      <h1>AUREVIA</h1>
      <div class="sub">Savings, thoughtfully · ${periodName} Statement</div>
      <p><b>Statement period:</b> ${start} to ${endDate}</p>
      <p><b>Total entries:</b> ${records.length}</p>

      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Plan</th>
            <th>Amount</th>
            <th>Note</th>
          </tr>
        </thead>
        <tbody>${tableRows}</tbody>
      </table>

      <table class="total">
        <tbody>${totalRows}</tbody>
      </table>
      <script>
        window.onload = () => window.print();
      <\/script>
    </body>
    </html>
  `);

  printWindow.document.close();
  hide("statementModal");
};
        $("backupBtn").onclick = () => {
          download(
            new Blob([JSON.stringify(state, null, 2)], {
              type: "application/json",
            }),
            "aurevia-backup.json",
          );
          toast("Backup downloaded");
        };
        function download(blob, name) {
          let a = document.createElement("a"),
            url = URL.createObjectURL(blob);
          a.href = url;
          a.download = name;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
        $("restoreBtn").onclick = () => $("restoreFile").click();
        $("restoreFile").onchange = async (e) => {
          let file = e.target.files[0];
          if (!file) return;
          try {
            let x = JSON.parse(await file.text());
            if (!Array.isArray(x.plans) || !Array.isArray(x.entries))
              throw Error();
            if (
              confirm("Restore this backup? Current data will be replaced.")
            ) {
              state = {
                plans: x.plans,
                entries: x.entries,
                theme: x.theme || "light",
                monthlyGoal: Number(x.monthlyGoal) || 0,
              };
              save();
              render();
              toast("Backup restored");
            }
          } catch (err) {
            toast("This backup file is not valid.");
          }
          e.target.value = "";
        };
        $("clearBtn").onclick = () => {
          if (
            confirm(
              "Permanently clear all AUREVIA plans and entries from this browser? Download a backup first if needed.",
            )
          ) {
            state = {
              plans: [],
              entries: [],
              theme: state.theme,
              monthlyGoal: 0,
            };
            save();
            render();
            toast("All data cleared");
          }
        };
        $("calcTarget").oninput = updateCalculator;
        $("calcDays").oninput = updateCalculator;
        $("saveMonthlyGoal").onclick = () => {
          const goal = Number($("monthlyGoalInput").value);
          if (!Number.isFinite(goal) || goal < 0) {
            toast("Enter a valid monthly goal.");
            return;
          }
          state.monthlyGoal = goal;
          save();
          renderInsights();
          toast(goal ? "Monthly goal saved" : "Monthly goal cleared");
        };
        // Keep the dashboard useful when opened in another tab of this browser.
        window.addEventListener("storage", (e) => {
          if (e.key === KEY) {
            load();
            render();
          }
        });
        load();
        render();
        updateCalculator();
      })();