// Expedia review page integration
// Extracts review data from each review card and sends it to Revimo.

const SELECTORS = {
  reviewCard: '[data-testid="review-card"]',
  respondButton: '[data-testid="supply-reviews-button--REVIEWS_RESPOND_SHEET"]',
  guestName: "h3.uitk-heading-6",
  score: "h3.uitk-heading-5",
  reviewBody: ".uitk-expando-peek-inner .uitk-text",
  cardText: ".uitk-text.uitk-type-300",
} as const;

const INJECTED_ATTR = "data-revimo-injected-expedia";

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

function extractRating(card: Element): number | null {
  try {
    const raw = cleanText(card.querySelector(SELECTORS.score)?.textContent);
    if (!raw) return null;

    const match = raw.match(/(\d+(?:[.,]\d+)?)\s*\/\s*10/i);
    if (!match) return null;

    const rating = parseFloat(match[1].replace(",", "."));
    return Number.isNaN(rating) ? null : rating;
  } catch {
    return null;
  }
}

function extractGuestName(card: Element): string | null {
  try {
    const headings = Array.from(card.querySelectorAll(SELECTORS.guestName))
      .map((el) => cleanText(el.textContent))
      .filter((text): text is string => Boolean(text));

    if (headings.length === 0) return null;

    // The guest name heading is first; later headings can be staff/reply metadata.
    return headings[0];
  } catch {
    return null;
  }
}

function parsePostedDate(text: string): string | null {
  const source = cleanText(text);
  if (!source) return null;

  // EN: "Posted Feb 22, 2026"
  // VN: "Gửi vào Feb 22, 2026"
  const match = source.match(
    /(?:Posted|Gửi vào)\s+([A-Za-z]{3,9})\s+(\d{1,2}),\s*(\d{4})/i
  );
  if (!match) return null;

  const month = monthToNumber(match[1]);
  if (!month) return null;

  const day = match[2].padStart(2, "0");
  return `${match[3]}-${month}-${day}`;
}

function extractReviewDate(card: Element): string | null {
  try {
    const texts = Array.from(card.querySelectorAll(SELECTORS.cardText))
      .map((el) => cleanText(el.textContent))
      .filter((text): text is string => Boolean(text));

    for (const text of texts) {
      const parsed = parsePostedDate(text);
      if (parsed) return parsed;
    }

    const blob = cleanText(card.textContent);
    return blob ? parsePostedDate(blob) : null;
  } catch {
    return null;
  }
}

function parseEnStayRangeNights(text: string): number | null {
  // Example: "Tue, Feb 17 – Fri, Feb 20, 2026"
  const match = text.match(
    /([A-Za-z]{3,9})\s+(\d{1,2})\s*[–-]\s*[A-Za-z]{3},?\s*([A-Za-z]{3,9})\s+(\d{1,2}),\s*(\d{4})/i
  );
  if (!match) return null;

  const startMonth = monthToNumber(match[1]);
  const endMonth = monthToNumber(match[3]);
  if (!startMonth || !endMonth) return null;

  const endYear = parseInt(match[5], 10);
  if (Number.isNaN(endYear)) return null;

  const startMonthNum = parseInt(startMonth, 10);
  const endMonthNum = parseInt(endMonth, 10);
  const startYear = startMonthNum > endMonthNum ? endYear - 1 : endYear;
  const startDay = parseInt(match[2], 10);
  const endDay = parseInt(match[4], 10);
  if (Number.isNaN(startDay) || Number.isNaN(endDay)) return null;

  const start = new Date(startYear, startMonthNum - 1, startDay);
  const end = new Date(endYear, endMonthNum - 1, endDay);
  const diff = Math.round((end.getTime() - start.getTime()) / 86400000);
  return diff > 0 ? diff : null;
}

function parseVnStayRangeNights(text: string): number | null {
  // Example: "Th 3, 17 thg 2 – Th 6, 20 thg 2, 2026"
  const match = text.match(
    /(\d{1,2})\s*thg\s*(\d{1,2})\s*[–-]\s*(?:CN|Th\s*\d)\s*,?\s*(\d{1,2})\s*thg\s*(\d{1,2}),\s*(\d{4})/i
  );
  if (!match) return null;

  const startDay = parseInt(match[1], 10);
  const startMonth = parseInt(match[2], 10);
  const endDay = parseInt(match[3], 10);
  const endMonth = parseInt(match[4], 10);
  const endYear = parseInt(match[5], 10);
  if (
    Number.isNaN(startDay) ||
    Number.isNaN(startMonth) ||
    Number.isNaN(endDay) ||
    Number.isNaN(endMonth) ||
    Number.isNaN(endYear)
  ) {
    return null;
  }

  const startYear = startMonth > endMonth ? endYear - 1 : endYear;
  const start = new Date(startYear, startMonth - 1, startDay);
  const end = new Date(endYear, endMonth - 1, endDay);
  const diff = Math.round((end.getTime() - start.getTime()) / 86400000);
  return diff > 0 ? diff : null;
}

function extractNights(card: Element): number | null {
  try {
    const texts = Array.from(card.querySelectorAll(SELECTORS.cardText))
      .map((el) => cleanText(el.textContent))
      .filter((text): text is string => Boolean(text));

    for (const text of texts) {
      const en = parseEnStayRangeNights(text);
      if (en) return en;
      const vn = parseVnStayRangeNights(text);
      if (vn) return vn;
    }

    return null;
  } catch {
    return null;
  }
}

function extractReviewText(card: Element): string | null {
  try {
    const text = cleanText(card.querySelector(SELECTORS.reviewBody)?.textContent);
    return text ?? null;
  } catch {
    return null;
  }
}

function extractReviewData(card: Element): RevimoInput {
  return {
    ota: "Expedia",
    reviewText: extractReviewText(card),
    rating: extractRating(card),
    guestName: extractGuestName(card),
    nationality: null,
    roomType: null,
    nights: extractNights(card),
    reviewDate: extractReviewDate(card),
  };
}

function createButton(): HTMLButtonElement {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.textContent = "Generate Reply with Revimo";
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
  if (card.hasAttribute(INJECTED_ATTR)) return;
  card.setAttribute(INJECTED_ATTR, "true");

  const btn = createButton();
  btn.addEventListener("click", async () => {
    const data = extractReviewData(card);
    await chrome.storage.local.set({ revimoInput: data });
    chrome.runtime.sendMessage({ type: "OPEN_REVIMO_TAB" });
  });

  const wrapper = document.createElement("div");
  wrapper.style.marginTop = "8px";
  wrapper.appendChild(btn);

  const respond = card.querySelector(SELECTORS.respondButton);
  if (respond?.parentElement) {
    respond.parentElement.insertAdjacentElement("afterend", wrapper);
    return;
  }

  card.appendChild(wrapper);
}

function injectAllButtons(): void {
  document.querySelectorAll(SELECTORS.reviewCard).forEach(injectButton);
}

injectAllButtons();

const observer = new MutationObserver(() => {
  injectAllButtons();
});

observer.observe(document.body, { childList: true, subtree: true });
