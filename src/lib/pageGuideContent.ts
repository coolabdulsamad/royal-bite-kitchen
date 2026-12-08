/**
 * Page-guide content for the floating "Explain this page" button.
 * Longest-prefix route match wins. Keep entries short and practical —
 * each item names a control or area and says what it does.
 */
export type GuideItem = { name: string; what: string };
export type GuideEntry = { title: string; intro: string; items: GuideItem[] };

type GuideRow = { match: string; guide: GuideEntry };

const SHOP: GuideRow[] = [
  {
    match: "/order/checkout",
    guide: {
      title: "Checkout",
      intro: "Confirm how you want your order and how you'll pay.",
      items: [
        { name: "Delivery / Pickup", what: "Choose a rider delivery to your address, or collect it yourself at the kitchen." },
        { name: "Zone", what: "Your delivery area — the fee shown is added to your total." },
        { name: "Address", what: "Where the rider should come. Saved addresses appear as one-tap chips; a new address can be saved to your address book." },
        { name: "Payment method", what: "Pay on handover (cash/transfer to the rider), pay online now with Paystack, or pay by bank transfer to the account shown." },
        { name: "Place order", what: "Sends your order to the kitchen. Online payment opens the secure Paystack page first." },
      ],
    },
  },
  {
    match: "/order/track",
    guide: {
      title: "Track order",
      intro: "Follow your order from the kitchen to your door, live.",
      items: [
        { name: "Timeline", what: "Each stage lights up as the kitchen and rider move your order forward. It refreshes automatically." },
        { name: "Order number + phone", what: "Guests: enter your order number and the phone you ordered with to see status." },
        { name: "Bank transfer banner", what: "If you chose transfer, the account details stay here until you pay." },
        { name: "Paid badge", what: "Confirms an online payment went through." },
      ],
    },
  },
  {
    match: "/order/cart",
    guide: {
      title: "Your tray",
      intro: "Everything you've picked, before you pay.",
      items: [
        { name: "Quantity − / +", what: "Change how many of each dish you want." },
        { name: "Remove", what: "Take a dish off the tray." },
        { name: "Summary", what: "Subtotal, delivery fee and total — no surprises at checkout." },
        { name: "Checkout", what: "Continue to delivery and payment." },
      ],
    },
  },
  {
    match: "/order/orders",
    guide: {
      title: "My orders",
      intro: "Your order history in one place.",
      items: [
        { name: "Order cards", what: "Each card shows the dishes, total and current status. Tap one to track it live." },
        { name: "Reorder", what: "Adds the same dishes to your tray again at today's prices." },
        { name: "Guest tracking", what: "Ordered without an account? Track with your order number and phone here." },
      ],
    },
  },
  {
    match: "/order/account",
    guide: {
      title: "Account",
      intro: "Sign in and manage everything about you.",
      items: [
        { name: "Google / Email / Phone tabs", what: "Three ways in: one-tap Google, email with password, or a code sent to your phone." },
        { name: "Profile card", what: "Your name and phone. The pencil lets you edit them." },
        { name: "Hub cards", what: "Shortcuts to addresses, favorites, transactions, orders, notifications, promos and help." },
        { name: "Sign out", what: "Ends this session on this device." },
      ],
    },
  },
  {
    match: "/order/addresses",
    guide: {
      title: "Saved addresses",
      intro: "Home, work, anywhere — save them once, tap once at checkout.",
      items: [
        { name: "+ Add new", what: "Opens the editor: label, street address, area, a map pin and notes for the rider." },
        { name: "Map", what: "Search a place or drag the pin so the rider finds your exact gate." },
        { name: "Default badge", what: "Your default address is pre-selected at checkout. 'Make default' moves it." },
        { name: "Edit / Delete", what: "Change details or remove an address. Old orders keep their original address." },
      ],
    },
  },
  {
    match: "/order/favorites",
    guide: {
      title: "Favorites",
      intro: "Dishes you hearted, kept in one grid.",
      items: [
        { name: "Dish cards", what: "Tap a card to open it and add it to your tray." },
        { name: "Heart icon", what: "Tap the heart on any dish anywhere in the shop to add or remove it here." },
      ],
    },
  },
  {
    match: "/order/notifications",
    guide: {
      title: "Notifications",
      intro: "Every kitchen update on your orders, newest first.",
      items: [
        { name: "Update rows", what: "Order received, being prepared, ready, rider on the way, completed — tap one to open live tracking." },
        { name: "Bell badge", what: "The bell in the top bar counts updates you haven't seen; opening this page clears it." },
      ],
    },
  },
  {
    match: "/order/transactions",
    guide: {
      title: "Transactions",
      intro: "Every payment linked to your orders.",
      items: [
        { name: "Rows", what: "Order number, how you paid (online, transfer or on handover) and the amount." },
        { name: "Settled total", what: "The sum of everything you've paid through the app." },
      ],
    },
  },
  {
    match: "/order/promos",
    guide: {
      title: "Promos & referrals",
      intro: "Deals and sharing.",
      items: [
        { name: "Referral card", what: "Share your link — friends order from it, and promotions land here when we run them." },
      ],
    },
  },
  {
    match: "/order/support",
    guide: {
      title: "Help & support",
      intro: "Real humans, one tap away.",
      items: [
        { name: "Call us", what: "Rings the kitchen line directly." },
        { name: "WhatsApp", what: "Opens a chat with us — order or ask anything there too." },
        { name: "FAQs", what: "Quick answers on delivery, payment and timing." },
      ],
    },
  },
  {
    match: "/order",
    guide: {
      title: "The menu",
      intro: "Everything cooking right now at Royal Bite Kitchen.",
      items: [
        { name: "Search", what: "Type a craving — jollof, swallow, drinks — and matching dishes appear instantly." },
        { name: "Category chips", what: "Filter the menu: Rice & Grains, Soups & Swallow, Proteins, Drinks." },
        { name: "Dish cards", what: "Tap a dish for sizes and extras, then add it to your tray. The heart saves it to Favorites." },
        { name: "Popular right now", what: "The dishes everyone is ordering this week." },
        { name: "Bell", what: "Order updates land here — a number bubble means something new." },
        { name: "WhatsApp card", what: "Prefer chatting? Order through WhatsApp or scan the QR with another phone." },
      ],
    },
  },
];

const STAFF: GuideRow[] = [
  {
    match: "/pos",
    guide: {
      title: "Point of Sale",
      intro: "The till — where walk-in sales happen.",
      items: [
        { name: "Menu grid", what: "Tap dishes to add them to the current ticket. Extras and sizes pop up when a dish has them." },
        { name: "Ticket panel", what: "The current order: quantities, notes, customer, and the running total." },
        { name: "Charge / Pay", what: "Opens payment — cash, POS terminal, or transfer. A sale only completes after payment." },
        { name: "Customer picker", what: "Attach a saved customer for credit sales and history, or sell to a walk-in." },
        { name: "Hold / park", what: "Pause a ticket and resume it later without losing anything." },
      ],
    },
  },
  {
    match: "/orders",
    guide: {
      title: "Orders board",
      intro: "Every open ticket — walk-in, web and WhatsApp — moving left to right.",
      items: [
        { name: "Status columns", what: "Placed → Preparing → Ready → Delivering → Done. Advance an order with its action button as the kitchen works." },
        { name: "Channel badges", what: "WEB (violet) and WHATSAPP (green) mark online orders; unmarked tickets are walk-ins." },
        { name: "Assign rider", what: "On delivery orders, pick a rider so the order appears on their board." },
        { name: "Cancel", what: "Cancels unpaid orders. Paid online orders can't be cancelled here — refund from Sales instead." },
      ],
    },
  },
  {
    match: "/sales",
    guide: {
      title: "Sales history",
      intro: "Every completed sale, searchable.",
      items: [
        { name: "Filters", what: "Narrow by date range, staff, or payment method." },
        { name: "Sale rows", what: "Tap a sale for full detail: items, payments and the staff who ran it." },
        { name: "Return / refund", what: "Reverses a sale — stock and money ledgers adjust automatically, and online payments are refunded on Paystack." },
      ],
    },
  },
  {
    match: "/customers",
    guide: {
      title: "Customers",
      intro: "Everyone who buys from you, with their balances.",
      items: [
        { name: "Customer list", what: "Tap a customer for their profile, purchases and what they owe." },
        { name: "Add customer", what: "Register someone new — phone is the key that links their web orders." },
        { name: "Credit balance", what: "What they owe you. Record repayments from their profile." },
      ],
    },
  },
  {
    match: "/stock",
    guide: {
      title: "Stock & inventory",
      intro: "Ingredients and items you keep count of.",
      items: [
        { name: "Stock list", what: "Quantities on hand with low-stock highlighting. Tap an item for its full movement history." },
        { name: "Add item", what: "Create a stock item with its unit and re-order level." },
        { name: "Stock in / out / waste", what: "Record deliveries, usage and spoilage — every movement is logged with who did it." },
      ],
    },
  },
  {
    match: "/attendance",
    guide: {
      title: "Attendance",
      intro: "Who is on shift right now.",
      items: [
        { name: "Clock in / out", what: "Staff clock in with their code; the log builds their hours automatically." },
        { name: "Today's list", what: "Everyone currently in, and when they started." },
      ],
    },
  },
  {
    match: "/menu",
    guide: {
      title: "Menu manager",
      intro: "Your dishes, prices and photos.",
      items: [
        { name: "Dish list", what: "Everything on the menu by category. Tap one to edit price, photo or availability." },
        { name: "Add dish", what: "New dish: name, category, price, photo, and optional extras (sizes, proteins)." },
        { name: "Availability", what: "Sold out? Toggle a dish off — it leaves the POS and the web shop instantly, no deleting." },
        { name: "Modifiers", what: "Reusable extra-groups (e.g. 'Choose protein') shared across dishes." },
      ],
    },
  },
  {
    match: "/money",
    guide: {
      title: "Money",
      intro: "Cash on hand, bank and POS — every naira in and out.",
      items: [
        { name: "Account cards", what: "Live balances: Cash on hand, Bank account, POS settlements." },
        { name: "Money in", what: "Record income that isn't a sale — owner investment, a loan received, other income." },
        { name: "Money out", what: "Record payouts — bank charges, owner draw, supplier payment, other." },
        { name: "Internal transfer", what: "Move money between your own accounts, e.g. depositing till cash into the bank." },
        { name: "Ledger", what: "The full transaction list below — balances are always the sum of these movements." },
      ],
    },
  },
  {
    match: "/accounts",
    guide: {
      title: "Accounts",
      intro: "The three money accounts and their transaction ledgers.",
      items: [
        { name: "Account selector", what: "Switch between Cash, Bank and POS to see each ledger." },
        { name: "Transactions", what: "Immutable rows — every sale payment, expense, payroll and transfer the system has posted." },
      ],
    },
  },
  {
    match: "/payroll",
    guide: {
      title: "Payroll",
      intro: "Monthly salary runs.",
      items: [
        { name: "Generate run", what: "Builds the month's payroll from staff salaries." },
        { name: "Pay", what: "Pays a run — balances are checked first, and each payment lands in the money ledger." },
        { name: "Run detail", what: "Tap a run to see each staff member's amount." },
      ],
    },
  },
  {
    match: "/activity",
    guide: {
      title: "Activity log",
      intro: "Who did what, when — the audit trail.",
      items: [
        { name: "Event list", what: "Logins, sales, refunds, settings changes and more, with the staff member and time." },
        { name: "Filters", what: "Narrow by staff or event type when investigating something." },
      ],
    },
  },
  {
    match: "/reports",
    guide: {
      title: "Reports center",
      intro: "Sixteen reports on every part of the business.",
      items: [
        { name: "Report chips", what: "Pick a report: sales, staff performance, stock, cash flow, profit & loss, customer debtors, partner settlements and more." },
        { name: "Date range", what: "Today, week, month or a custom range — every report respects it." },
        { name: "Print / CSV", what: "Print a clean copy or export the numbers to Excel." },
      ],
    },
  },
  {
    match: "/settlements",
    guide: {
      title: "Partner settlements",
      intro: "What delivery partners (Glovo, Chowdeck) owe you.",
      items: [
        { name: "Partner cards", what: "Outstanding balances per partner — their commission is already deducted." },
        { name: "Record settlement", what: "When a partner pays out, record it here to clear the balance." },
      ],
    },
  },
  {
    match: "/staff",
    guide: {
      title: "Staff",
      intro: "Your team and their access.",
      items: [
        { name: "Staff list", what: "Everyone with their role and status. Tap one for full profile, salary and documents." },
        { name: "Add staff", what: "Create a login: name, role, staff code and password." },
        { name: "Deactivate", what: "Suspends a login without deleting history — they can no longer sign in." },
      ],
    },
  },
  {
    match: "/settings",
    guide: {
      title: "Settings",
      intro: "The control room — business details, ordering, payments and integrations.",
      items: [
        { name: "Business profile", what: "Name, address, phone and hours — shown on receipts and the web shop." },
        { name: "Online ordering", what: "Master switch for the web shop, prep-time notice, pickup and delivery zones with per-zone fees." },
        { name: "Payments (Paystack)", what: "Your Paystack keys power online card payments. Test keys for rehearsal, live keys for real money." },
        { name: "Bank transfer", what: "The account customers see when they choose 'pay by transfer'." },
        { name: "WhatsApp", what: "Connects the WhatsApp ordering bot: phone number ID, access token, verify token. The log shows every conversation." },
        { name: "Instagram", what: "Connects the Instagram DM ordering bot: page ID, access token, verify token. Customers order by chatting in your DMs." },
        { name: "Google sign-in", what: "The Google Client ID that enables one-tap sign-in on the web shop." },
      ],
    },
  },
  {
    match: "/permissions",
    guide: {
      title: "Roles & permissions",
      intro: "Exactly what each role can see and do.",
      items: [
        { name: "Matrix", what: "Rows are roles, columns are areas (sales, stock, money…). Set each to none, view or manage." },
        { name: "Save", what: "Changes apply to everyone with that role on their next action." },
      ],
    },
  },
  {
    match: "/display",
    guide: {
      title: "Customer display",
      intro: "The screen facing your customer at the counter.",
      items: [
        { name: "Live ticket", what: "Mirrors whatever the cashier rings up on the POS — items and total update in real time." },
      ],
    },
  },
  {
    match: "/account",
    guide: {
      title: "My profile",
      intro: "Your staff account.",
      items: [
        { name: "Profile", what: "Your details and staff code." },
        { name: "Change password", what: "Update your own sign-in secret." },
      ],
    },
  },
];

const FALLBACK: GuideEntry = {
  title: "This page",
  intro: "Part of Royal Bite Kitchen.",
  items: [
    { name: "Navigation", what: "Use the sidebar (staff) or the tabs (shop) to move between sections." },
    { name: "Help", what: "This button on any page explains what you see." },
  ],
};

const ALL = [...SHOP, ...STAFF];

/** Longest-prefix match, so /stock/12 gets the /stock guide. */
export function guideFor(pathname: string): GuideEntry {
  let best: GuideRow | null = null;
  for (const row of ALL) {
    if (
      (pathname === row.match || pathname.startsWith(row.match + "/")) &&
      (!best || row.match.length > best.match.length)
    ) {
      best = row;
    }
  }
  return best?.guide ?? FALLBACK;
}
