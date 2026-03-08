// Trip.com review page integration
// Extracts review data from each review card and sends it to Revimo.

const SELECTORS = {
  reviewCard: ".row.ct61sa9",
  score: ".rm4a15u .m16",
  userName: ".u3p7kqv > div:nth-child(2) > .row",
  roomType: ".u3p7kqv .h11n6odi",
  orderInfoLink: 'a[he-click="order_info"]',
  reviewContainer: ".c14x9pna",
  reviewDate: ".c14x9pna .pd7lwpr",
  showOriginalContainer: ".ctix623",
} as const;

const INJECTED_ATTR = "data-revimo-injected-trip";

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

function normalizeForDate(value: string): string {
  // Normalize full-width forms and collapse unusual spaces.
  return value.normalize("NFKC").replace(/\u00a0/g, " ");
}

function extractScore(card: Element): number | null {
  try {
    const raw = cleanText(card.querySelector(SELECTORS.score)?.textContent);
    if (!raw) return null;
    const match = raw.match(/(\d+(?:[.,]\d+)?)/);
    if (!match) return null;
    const score = parseFloat(match[1].replace(",", "."));
    return Number.isNaN(score) ? null : score;
  } catch {
    return null;
  }
}

function extractReviewText(card: Element): string | null {
  try {
    const container = card.querySelector(SELECTORS.reviewContainer);
    if (!container) return null;

    const lines = Array.from(container.querySelectorAll("p.r14"))
      .map((el) => cleanText(el.textContent))
      .filter((text): text is string => Boolean(text));

    return lines.length > 0 ? lines.join("\n") : null;
  } catch {
    return null;
  }
}

function getShowOriginalTrigger(card: Element): HTMLElement | null {
  const container = card.querySelector(SELECTORS.showOriginalContainer);
  if (!(container instanceof HTMLElement)) return null;

  const text = cleanText(container.textContent)?.toLowerCase() ?? "";
  if (text.includes("show original") || text.includes("hiển thị bản gốc")) {
    return container;
  }

  return null;
}

async function ensureOriginalReviewText(card: Element): Promise<void> {
  try {
    const trigger = getShowOriginalTrigger(card);
    if (!trigger) return;

    const before = extractReviewText(card);
    trigger.click();

    // Wait until review text switches.
    for (let i = 0; i < 10; i++) {
      await new Promise((resolve) => setTimeout(resolve, 150));
      const after = extractReviewText(card);
      if (after && after !== before) return;
    }
  } catch {
    // If switching fails, continue with currently visible text.
  }
}

function extractRoomType(card: Element): string | null {
  try {
    // First, try direct selector from sampled DOM.
    const direct = cleanText(card.querySelector(SELECTORS.roomType)?.textContent);
    if (direct) return direct;

    // Fallback: find room block around "order_info" link.
    const orderInfo = card.querySelector(SELECTORS.orderInfoLink);
    if (!(orderInfo instanceof HTMLElement)) return null;

    const roomBlock = orderInfo.closest("div")?.parentElement;
    if (!roomBlock) return null;

    const pCandidates = Array.from(roomBlock.querySelectorAll("p"))
      .map((el) => cleanText(el.textContent))
      .filter((text): text is string => Boolean(text));

    return pCandidates.length > 0 ? pCandidates[0] : null;
  } catch {
    return null;
  }
}

function parseTripDate(text: string): string | null {
  const source = cleanText(normalizeForDate(text));
  if (!source) return null;

  // English: "Posted on: 15:43:36, Feb 1, 2026"
  const en = source.match(/([A-Za-z]{3,9})\s+(\d{1,2}),\s*(\d{4})/);
  if (en) {
    const monthMap: Record<string, string> = {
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
    const month = monthMap[en[1].toLowerCase()];
    if (month) {
      const day = en[2].padStart(2, "0");
      return `${en[3]}-${month}-${day}`;
    }
  }

  // Vietnamese short: "... 29 thg 1, 2026"
  const vn = source.match(/(\d{1,2})\s*thg\.?\s*(\d{1,2})\s*,?\s*(\d{4})/i);
  if (vn) {
    const day = vn[1].padStart(2, "0");
    const month = vn[2].padStart(2, "0");
    return `${vn[3]}-${month}-${day}`;
  }

  // Vietnamese full: "... 29 tháng 1, 2026"
  const vnFull = source.match(/(\d{1,2})\s*tháng\s*(\d{1,2})\s*,?\s*(\d{4})/i);
  if (vnFull) {
    const day = vnFull[1].padStart(2, "0");
    const month = vnFull[2].padStart(2, "0");
    return `${vnFull[3]}-${month}-${day}`;
  }

  return null;
}

function extractReviewDate(card: Element): string | null {
  try {
    const blob = normalizeForDate(card.textContent ?? "");

    // Prefer explicit "posted" line in current locale.
    // EN: "Posted on: 15:43:36, Feb 1, 2026"
    const enPosted = blob.match(
      /Posted on:\s*\d{1,2}:\d{2}:\d{2},\s*([A-Za-z]{3,9}\s+\d{1,2},\s*\d{4})/i
    );
    if (enPosted) {
      const parsed = parseTripDate(enPosted[1]);
      if (parsed) return parsed;
    }

    // VN: "Đăng vào: 12:06:22, 8 thg 3, 2026"
    const vnPosted = blob.match(
      /Đăng vào:\s*\d{1,2}:\d{2}:\d{2},\s*(\d{1,2}\s*thg\.?\s*\d{1,2},\s*\d{4})/i
    );
    if (vnPosted) {
      const parsed = parseTripDate(vnPosted[1]);
      if (parsed) return parsed;
    }

    const candidates = [
      cleanText(card.querySelector(SELECTORS.reviewDate)?.textContent),
      ...Array.from(card.querySelectorAll("p"))
        .map((el) => cleanText(el.textContent))
        .filter((text): text is string => Boolean(text)),
    ];

    for (const text of candidates) {
      if (!text) continue;
      const parsed = parseTripDate(text);
      if (parsed) return parsed;
    }

    // Last fallback: parse directly from whole card text.
    const fullText = cleanText(blob);
    if (!fullText) return null;
    return parseTripDate(fullText);

  } catch {
    return null;
  }
}

function debugReviewDate(card: Element): Record<string, unknown> {
  const blob = normalizeForDate(card.textContent ?? "");
  const direct = cleanText(card.querySelector(SELECTORS.reviewDate)?.textContent);
  const pLines = Array.from(card.querySelectorAll("p"))
    .map((el) => cleanText(el.textContent))
    .filter((text): text is string => Boolean(text));

  const enPosted = blob.match(
    /Posted on:\s*\d{1,2}:\d{2}:\d{2},\s*([A-Za-z]{3,9}\s+\d{1,2},\s*\d{4})/i
  );
  const vnPosted = blob.match(
    /Đăng vào:\s*\d{1,2}:\d{2}:\d{2},\s*(\d{1,2}\s*thg\.?\s*\d{1,2},\s*\d{4})/i
  );

  return {
    directReviewDateNode: direct,
    enPostedMatch: enPosted?.[0] ?? null,
    vnPostedMatch: vnPosted?.[0] ?? null,
    parsedDirect: direct ? parseTripDate(direct) : null,
    parsedPLineFirst10: pLines.slice(0, 10).map((line) => ({
      line,
      parsed: parseTripDate(line),
    })),
    parsedBlob: parseTripDate(blob),
    blobContainsDangVao: /Đăng vào/i.test(blob),
    blobPreview: blob.slice(0, 1200),
  };
}

async function extractReviewData(card: Element): Promise<RevimoInput> {
  await ensureOriginalReviewText(card);
  return {
    ota: "Trip.com",
    reviewText: extractReviewText(card),
    rating: extractScore(card),
    guestName: cleanText(card.querySelector(SELECTORS.userName)?.textContent),
    nationality: null,
    roomType: extractRoomType(card),
    nights: null,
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
    const data = await extractReviewData(card);
    await chrome.storage.local.set({ revimoInput: data });
    chrome.runtime.sendMessage({ type: "OPEN_REVIMO_TAB" });
  });

  const wrapper = document.createElement("div");
  wrapper.style.marginTop = "8px";
  wrapper.appendChild(btn);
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
