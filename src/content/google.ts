// Google reviews page integration (Google Search reviews dialog)
// Extracts review data from each review card and sends it to Revimo.

const SELECTORS = {
  reviewCard: "article.VaHEVc",
  guestName: ".N0c6q.JhRJje a, .N0c6q.JhRJje",
  ratingBadge: 'span[role="img"][aria-label]',
  reviewDate: ".KEfuhb",
  reviewFull: '[jsname="PBWx0c"]',
  reviewPreview: '[jsname="lvvS4b"]',
  reviewDetailsBlock: ".fjB0Xb",
} as const;

const INJECTED_ATTR = "data-revimo-injected-google";
const WRAPPER_CLASS = "revimo-google-wrapper";
const BUTTON_CLASS = "revimo-google-button";

interface RevimoInput {
  ota: string;
  reviewText: string | null;
  rating: number | null;
  guestName: string | null;
  nationality: string | null;
  roomType: string | null;
  nights: number | null;
  reviewDate: string | null;
}

function cleanText(value: string | null | undefined): string | null {
  const text = value?.replace(/\s+/g, " ").trim();
  return text ? text : null;
}

function monthToNumber(monthRaw: string): string | null {
  const map: Record<string, string> = {
    jan: "01",
    january: "01",
    feb: "02",
    february: "02",
    mar: "03",
    march: "03",
    apr: "04",
    april: "04",
    may: "05",
    jun: "06",
    june: "06",
    jul: "07",
    july: "07",
    aug: "08",
    august: "08",
    sep: "09",
    sept: "09",
    september: "09",
    oct: "10",
    october: "10",
    nov: "11",
    november: "11",
    dec: "12",
    december: "12",
  };
  return map[monthRaw.toLowerCase()] ?? null;
}

function extractGuestName(card: Element): string | null {
  try {
    const el = card.querySelector(SELECTORS.guestName);
    return cleanText(el?.textContent);
  } catch {
    return null;
  }
}

function extractRating(card: Element): number | null {
  try {
    const badges = Array.from(card.querySelectorAll(SELECTORS.ratingBadge));
    for (const badge of badges) {
      const label = badge.getAttribute("aria-label");
      const raw = cleanText(label);
      if (!raw) continue;

      // EN: "5 out of 5 stars"
      // VN: "5/5 sao"
      const slash = raw.match(/(\d+(?:[.,]\d+)?)\s*\/\s*5/i);
      if (slash) {
        const value = parseFloat(slash[1].replace(",", "."));
        return Number.isNaN(value) ? null : value * 2;
      }

      const outOf = raw.match(/(\d+(?:[.,]\d+)?)\s*out of\s*5/i);
      if (outOf) {
        const value = parseFloat(outOf[1].replace(",", "."));
        return Number.isNaN(value) ? null : value * 2;
      }
    }
    return null;
  } catch {
    return null;
  }
}

function parseGoogleDate(text: string): string | null {
  const source = cleanText(text);
  if (!source) return null;

  // EN: "5 Dec 2024" / "Dec 5, 2024"
  const enDayFirst = source.match(/^(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})$/);
  if (enDayFirst) {
    const month = monthToNumber(enDayFirst[2]);
    if (!month) return null;
    const day = enDayFirst[1].padStart(2, "0");
    return `${enDayFirst[3]}-${month}-${day}`;
  }

  const enMonthFirst = source.match(
    /^([A-Za-z]{3,9})\s+(\d{1,2}),\s*(\d{4})$/
  );
  if (enMonthFirst) {
    const month = monthToNumber(enMonthFirst[1]);
    if (!month) return null;
    const day = enMonthFirst[2].padStart(2, "0");
    return `${enMonthFirst[3]}-${month}-${day}`;
  }

  // VN: "5 thg 12, 2024"
  const vn = source.match(/^(\d{1,2})\s*thg\s*(\d{1,2}),\s*(\d{4})$/i);
  if (vn) {
    const day = vn[1].padStart(2, "0");
    const month = vn[2].padStart(2, "0");
    return `${vn[3]}-${month}-${day}`;
  }

  const relative = parseRelativeGoogleDate(source);
  if (relative) return relative;

  return null;
}

function toYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseRelativeGoogleDate(source: string): string | null {
  const text = source.toLowerCase();
  const now = new Date();
  now.setHours(0, 0, 0, 0);

  if (text === "today") return toYmd(now);
  if (text === "hôm nay") return toYmd(now);
  if (text === "yesterday") {
    const d = new Date(now);
    d.setDate(d.getDate() - 1);
    return toYmd(d);
  }
  if (text === "hôm qua") {
    const d = new Date(now);
    d.setDate(d.getDate() - 1);
    return toYmd(d);
  }

  const day = text.match(/^(\d+)\s+days?\s+ago$/);
  if (day) {
    const d = new Date(now);
    d.setDate(d.getDate() - parseInt(day[1], 10));
    return toYmd(d);
  }

  if (text === "a day ago" || text === "1 day ago") {
    const d = new Date(now);
    d.setDate(d.getDate() - 1);
    return toYmd(d);
  }
  const dayVn = text.match(/^(\d+)\s+ngày\s+trước$/);
  if (dayVn) {
    const d = new Date(now);
    d.setDate(d.getDate() - parseInt(dayVn[1], 10));
    return toYmd(d);
  }
  if (text === "1 ngày trước" || text === "một ngày trước") {
    const d = new Date(now);
    d.setDate(d.getDate() - 1);
    return toYmd(d);
  }

  const week = text.match(/^(\d+)\s+weeks?\s+ago$/);
  if (week) {
    const d = new Date(now);
    d.setDate(d.getDate() - parseInt(week[1], 10) * 7);
    return toYmd(d);
  }

  if (text === "a week ago" || text === "1 week ago") {
    const d = new Date(now);
    d.setDate(d.getDate() - 7);
    return toYmd(d);
  }
  const weekVn = text.match(/^(\d+)\s+tuần\s+trước$/);
  if (weekVn) {
    const d = new Date(now);
    d.setDate(d.getDate() - parseInt(weekVn[1], 10) * 7);
    return toYmd(d);
  }
  if (text === "1 tuần trước" || text === "một tuần trước") {
    const d = new Date(now);
    d.setDate(d.getDate() - 7);
    return toYmd(d);
  }

  const month = text.match(/^(\d+)\s+months?\s+ago$/);
  if (month) {
    const d = new Date(now);
    d.setMonth(d.getMonth() - parseInt(month[1], 10));
    return toYmd(d);
  }

  if (text === "a month ago" || text === "1 month ago") {
    const d = new Date(now);
    d.setMonth(d.getMonth() - 1);
    return toYmd(d);
  }
  const monthVn = text.match(/^(\d+)\s+tháng\s+trước$/);
  if (monthVn) {
    const d = new Date(now);
    d.setMonth(d.getMonth() - parseInt(monthVn[1], 10));
    return toYmd(d);
  }
  if (text === "1 tháng trước" || text === "một tháng trước") {
    const d = new Date(now);
    d.setMonth(d.getMonth() - 1);
    return toYmd(d);
  }

  const year = text.match(/^(\d+)\s+years?\s+ago$/);
  if (year) {
    const d = new Date(now);
    d.setFullYear(d.getFullYear() - parseInt(year[1], 10));
    return toYmd(d);
  }

  if (text === "a year ago" || text === "1 year ago") {
    const d = new Date(now);
    d.setFullYear(d.getFullYear() - 1);
    return toYmd(d);
  }
  const yearVn = text.match(/^(\d+)\s+năm\s+trước$/);
  if (yearVn) {
    const d = new Date(now);
    d.setFullYear(d.getFullYear() - parseInt(yearVn[1], 10));
    return toYmd(d);
  }
  if (text === "1 năm trước" || text === "một năm trước") {
    const d = new Date(now);
    d.setFullYear(d.getFullYear() - 1);
    return toYmd(d);
  }

  return null;
}

function extractReviewDate(card: Element): string | null {
  try {
    const text = cleanText(card.querySelector(SELECTORS.reviewDate)?.textContent);
    if (!text) return null;
    return parseGoogleDate(text);
  } catch {
    return null;
  }
}

function extractReviewText(card: Element): string | null {
  try {
    const full = card.querySelector(SELECTORS.reviewFull);
    if (full) {
      const clone = full.cloneNode(true);
      if (clone instanceof HTMLElement) {
        clone.querySelectorAll(SELECTORS.reviewDetailsBlock).forEach((el) => {
          el.remove();
        });
        const text = cleanText(clone.textContent);
        if (text) return text;
      }
    }

    const preview = cleanText(card.querySelector(SELECTORS.reviewPreview)?.textContent);
    return preview;
  } catch {
    return null;
  }
}

function extractReviewData(card: Element): RevimoInput {
  return {
    ota: "Google Map",
    reviewText: extractReviewText(card),
    rating: extractRating(card),
    guestName: extractGuestName(card),
    nationality: null,
    roomType: null,
    nights: null,
    reviewDate: extractReviewDate(card),
  };
}

function createButton(): HTMLButtonElement {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.textContent = "Reply with Revimo";
  btn.className = BUTTON_CLASS;
  btn.style.cssText = `
    background-color: #6366f1;
    color: #ffffff;
    border: none;
    border-radius: 4px;
    padding: 8px 16px;
    font-size: 14px;
    font-weight: 500;
    line-height: 1.5;
    cursor: pointer;
    transition: background-color 0.15s ease;
    margin-top: 8px;
  `;
  btn.addEventListener("mouseenter", () => {
    btn.style.backgroundColor = "#4f46e5";
  });
  btn.addEventListener("mouseleave", () => {
    btn.style.backgroundColor = "#6366f1";
  });
  return btn;
}

function injectButton(card: Element): void {
  if (card.querySelector(`.${WRAPPER_CLASS}`)) return;
  card.setAttribute(INJECTED_ATTR, "true");

  const btn = createButton();
  btn.addEventListener("click", async () => {
    const data = extractReviewData(card);
    await chrome.storage.local.set({ revimoInput: data });
    chrome.runtime.sendMessage({ type: "OPEN_REVIMO_TAB" });
  });

  const wrapper = document.createElement("div");
  wrapper.className = WRAPPER_CLASS;
  wrapper.style.marginTop = "8px";
  wrapper.appendChild(btn);

  const reviewTextBlock = card.querySelector(".gyKkFe.JhRJje.Fv38Af");
  if (reviewTextBlock?.parentElement) {
    reviewTextBlock.parentElement.insertAdjacentElement("beforeend", wrapper);
    return;
  }

  card.appendChild(wrapper);
}

function injectAllButtonsInDialog(dialog: ParentNode): void {
  dialog.querySelectorAll(SELECTORS.reviewCard).forEach(injectButton);
}

function injectAllButtons(): void {
  injectAllButtonsInDialog(document);
}

injectAllButtons();

const observer = new MutationObserver(() => {
  injectAllButtons();
});

observer.observe(document.body, { childList: true, subtree: true });
