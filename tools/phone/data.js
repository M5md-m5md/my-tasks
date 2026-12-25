// Sample tasks for the phone options. Dates are set from today, so nothing looks old.
(() => {
  const p = n => String(n).padStart(2, "0");
  const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
  const at = h => new Date(Date.now() - h * 3600e3).toISOString();
  const base = { about: "", due: "", owner: "", giver: "Muhammad", maker: "Muhammad", notes: "", source: "", source_text: "", source_chat: "", now: "", ask: "", next: "", steps: [], after: 0, repeat: "", star: false, msgs: [], waiting: false, news: false, by: "Claude", created: at(70), updated: at(3) };
  const hist = l => l.map(([h, by, text]) => ({ at: at(h), by, text }));
  const T = [
    { id: 1, title: "Approve the web app design", about: "The final design of the Majlis website, before Salem builds it.", project: "Majlis", status: "check", due: day(0), star: true,
      now: "The design is finished. All 6 pages work.", ask: "Click through the design and say if it is final.", next: "Claude prepares the hand-off for Salem.",
      steps: [{ t: "Open the design on your laptop", done: true }, { t: "Check the Projects page", done: false }, { t: "Check the Questions page", done: false }],
      notes: `The web app is the laptop version of Majlis.\nIt has 6 pages. Every button works on sample data.\nSalem builds it after your OK.\nUpdates\n${day(-2)}: You picked the board layout.\n${day(-1)}: Claude finished the Files page.`,
      source_text: "Let's finalize the web app design so Salem can start on it.", source_chat: "A chat in the Claude project Majlis (AI Assistant), thread: Design the Majlis web app.",
      history: hist([[70, "Claude", "Created"], [48, "Claude", "moved to Doing"], [5, "Claude", "moved to Check"]]),
      msgs: [{ from: "Muhammad", text: "Is the Files page included?", at: at(6) }, { from: "Claude", text: "Yes. The Files page is ready.\nAll 6 pages are in the design now.", at: at(5) }] },
    { id: 2, title: "Prepare the Q1 client review", about: "A short review meeting with the client about the last 3 months.", project: "Clients", status: "doing", due: day(1), after: 5,
      now: "The numbers are in. The slides are half done.", ask: "Choose the 3 results to show first.", next: "Claude finishes the slides after you choose.",
      steps: [{ t: "Collect the numbers", done: true }, { t: "Choose the 3 main results", done: false }, { t: "Finish the slides", done: false }],
      notes: "The client wants a short meeting.\nKeep it to 8 slides.", source_text: "We need to do the Q1 review with the client.", source_chat: "Meeting with the client team.", history: hist([[50, "Claude", "Created"], [20, "Claude", "moved to Doing"]]) },
    { id: 3, title: "Call the trademark lawyer", about: "Protect the Majlis name before launch.", project: "Majlis", status: "todo", due: day(0),
      history: hist([[40, "Muhammad", "Created"]]) },
    { id: 4, title: "Confirm the January build plan", about: "The week by week plan for the app.", project: "Majlis", status: "todo", due: day(3),
      now: "Not started. Salem sends the timeline first.", ask: "Read the plan and say yes, or list what to change.", next: "Salem starts the build after your OK.", history: hist([[30, "Claude", "Created"]]) },
    { id: 5, title: "Send the build timeline", about: "A week by week plan for January and February.", project: "Majlis", status: "doing", due: day(2), owner: "Salem",
      now: "Salem is working on it.", ask: "", next: "Salem sends it. You follow up.", history: hist([[60, "Claude", "Created"], [26, "Salem", "moved to Doing"]]) },
    { id: 6, title: "Weekly numbers for the team", about: "A short list of this week's results.", project: "Clients", status: "todo", due: day(6), repeat: "week", history: hist([[90, "Muhammad", "Created"]]) },
  ].map(t => ({ ...base, ...t }));
  return { tasks: T, questions: [], team: [], projects: [{ name: "Majlis", roadmap: [], files: [], members: ["Salem"] }, { name: "Clients", roadmap: [], files: [] }] };
})()
