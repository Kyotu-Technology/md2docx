function cleanContentOutsideCodeBlocks(content) {
  const lines = content.split("\n");
  let inCodeBlock = false;
  return lines
    .map((line) => {
      if (line.startsWith("```")) {
        inCodeBlock = !inCodeBlock;
        return line;
      }
      if (inCodeBlock) return line;
      const codeSpans = [];
      line = line.replace(/`[^`\n]+`/g, (m) => {
        const i = codeSpans.length;
        codeSpans.push(m);
        return `\x00${i}\x00`;
      });
      line = line
        .replace(/&nbsp;/g, " ")
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/\u2014/g, "-")
        .replace(/\u2013/g, "-");
      while (/<\/?[a-zA-Z][^>]*>/.test(line)) {
        line = line.replace(/<\/?[a-zA-Z][^>]*>/g, "");
      }
      line = line.replace(/\x00(\d+)\x00/g, (_, i) => codeSpans[i]);
      return line;
    })
    .join("\n");
}

export function parseMarkdown(content) {
  content = cleanContentOutsideCodeBlocks(content);

  const lines = content.split("\n");
  let metadata = {};
  let bodyLines = lines;
  let hasExplicitFrontmatter = false;

  if (lines[0] === "---") {
    const endIndex = lines.findIndex((l, i) => i > 0 && l === "---");
    if (endIndex > 0) {
      hasExplicitFrontmatter = true;
      const yamlLines = lines.slice(1, endIndex);
      yamlLines.forEach((line) => {
        const match = line.match(/^([\w-]+):\s*"?([^"]*)"?$/);
        if (match) metadata[match[1]] = match[2];
      });
      bodyLines = lines.slice(endIndex + 1);
    }
  }

  const explicitFields = {
    title: metadata.title || null,
    subtitle: metadata.subtitle || null,
    author: metadata.author || null,
    date: metadata.date || null,
  };

  if (!metadata.title) {
    const firstH1 = bodyLines.find((l) => l.match(/^# /));
    metadata.title = firstH1 ? firstH1.replace(/^# /, "") : "Document";
  }

  if (!metadata.date) {
    const now = new Date();
    const months = [
      "January",
      "February",
      "March",
      "April",
      "May",
      "June",
      "July",
      "August",
      "September",
      "October",
      "November",
      "December",
    ];
    metadata.date = `${months[now.getMonth()]} ${now.getFullYear()}`;
  }

  metadata._hasExplicitFrontmatter = hasExplicitFrontmatter;
  metadata._explicitFields = explicitFields;

  return { metadata, body: bodyLines.join("\n") };
}

export function parseBodyToElements(body) {
  const elements = [];
  const lines = body.split("\n");
  let i = 0;
  let numListCounter = 0;
  let inCodeBlock = false;
  let codeBlockContent = [];
  let codeBlockLang = "";
  let codeBlockStart = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (line.startsWith("```")) {
      if (!inCodeBlock) {
        inCodeBlock = true;
        codeBlockLang = line.slice(3).trim().toLowerCase();
        codeBlockContent = [];
        codeBlockStart = i;
      } else {
        inCodeBlock = false;
        if (codeBlockLang === "mermaid") {
          elements.push({
            type: "mermaid",
            content: codeBlockContent.join("\n"),
            line: codeBlockStart,
          });
        } else {
          elements.push({
            type: "codeblock",
            content: codeBlockContent.join("\n"),
            language: codeBlockLang,
            line: codeBlockStart,
          });
        }
      }
      i++;
      continue;
    }

    if (inCodeBlock) {
      codeBlockContent.push(line);
      i++;
      continue;
    }
    if (line.trim() === "") {
      i++;
      continue;
    }

    const h4Match = line.match(/^#### (.+)$/);
    const h3Match = line.match(/^### (.+)$/);
    const h2Match = line.match(/^## (.+)$/);
    const h1Match = line.match(/^# (.+)$/);

    if (h4Match) {
      elements.push({ type: "h4", content: h4Match[1], line: i });
      i++;
      continue;
    }
    if (h3Match) {
      elements.push({ type: "h3", content: h3Match[1], line: i });
      i++;
      continue;
    }
    if (h2Match) {
      elements.push({ type: "h2", content: h2Match[1], line: i });
      i++;
      continue;
    }
    if (h1Match) {
      elements.push({ type: "h1", content: h1Match[1], line: i });
      i++;
      continue;
    }

    if (line.match(/^(-{3,}|\*{3,}|_{3,})$/)) {
      elements.push({ type: "hr", line: i });
      i++;
      continue;
    }

    if (line.match(/^>\s?/)) {
      const startLine = i;
      const quoteLines = [];
      while (i < lines.length && lines[i].match(/^>\s?/)) {
        quoteLines.push(lines[i].replace(/^>\s?/, ""));
        i++;
      }
      elements.push({ type: "blockquote", content: quoteLines.join(" "), line: startLine });
      continue;
    }

    if (line.includes("|") && lines[i + 1]?.match(/^\|?[\s-:|]+\|?$/)) {
      const startLine = i;
      const tableRows = [];
      while (i < lines.length && lines[i].includes("|")) {
        const raw = lines[i].split("|").map((c) => c.trim());
        if (raw.length > 0 && raw[0] === "") raw.shift();
        if (raw.length > 0 && raw[raw.length - 1] === "") raw.pop();
        const row = raw;
        if (!lines[i].match(/^[\s-:|]+$/)) tableRows.push(row);
        i++;
      }
      const maxCols = tableRows.reduce((m, r) => Math.max(m, r.length), 0);
      const normalizedRows = tableRows.map((r) =>
        r.length < maxCols ? [...r, ...Array(maxCols - r.length).fill("")] : r
      );
      elements.push({ type: "table", rows: normalizedRows, line: startLine });
      continue;
    }

    if (line.match(/^[\s]*[-*+] \[([ xX])\] /)) {
      const startLine = i;
      const items = [];
      while (i < lines.length && lines[i].match(/^[\s]*[-*+] \[([ xX])\] /)) {
        const match = lines[i].match(/^[\s]*[-*+] \[([ xX])\] (.*)$/);
        if (match) items.push({ checked: match[1].toLowerCase() === "x", text: match[2] });
        i++;
      }
      elements.push({ type: "checklist", items, line: startLine });
      continue;
    }

    if (line.match(/^[\s]*[-*+] /)) {
      const startLine = i;
      const baseIndent = (line.match(/^([\s]*)/)[1] || "").replace(/\t/g, "  ").length;
      const items = [];
      while (i < lines.length) {
        if (lines[i].match(/^[\s]*[-*+] /)) {
          const indent = (lines[i].match(/^([\s]*)/)[1] || "").replace(/\t/g, "  ").length;
          items.push({
            text: lines[i].replace(/^[\s]*[-*+] /, ""),
            level: indent - baseIndent >= 2 ? 1 : 0,
            srcLine: i,
          });
          i++;
          continue;
        }
        if (lines[i].trim() === "") {
          let k = i + 1;
          while (k < lines.length && lines[k].trim() === "") k++;
          if (k < lines.length && lines[k].match(/^[\s]*[-*+] /)) {
            i = k;
            continue;
          }
        }
        break;
      }
      elements.push({ type: "bulletlist", items, line: startLine });
      continue;
    }

    if (line.match(/^[\s]*\d+[.)] /)) {
      const startLine = i;
      const startMatch = line.match(/^[\s]*(\d+)([.)]) /);
      const start = parseInt(startMatch[1], 10);
      const marker = startMatch[2];
      const baseIndent = (line.match(/^([\s]*)/)[1] || "").replace(/\t/g, "  ").length;
      const items = [];
      while (i < lines.length) {
        if (lines[i].match(/^[\s]*\d+[.)] /)) {
          const indentMatch = lines[i].match(/^([\s]*)/);
          const indent = indentMatch[1].replace(/\t/g, "  ").length;
          const level = indent - baseIndent >= 2 ? 1 : 0;
          const itemMarkerMatch = lines[i].match(/^[\s]*\d+([.)]) /);
          const itemMarker = itemMarkerMatch[1];
          items.push({
            text: lines[i].replace(/^[\s]*\d+[.)] /, ""),
            level,
            marker: itemMarker,
            srcLine: i,
          });
          i++;
          continue;
        }
        if (lines[i].trim() === "") {
          let k = i + 1;
          while (k < lines.length && lines[k].trim() === "") k++;
          if (k < lines.length && lines[k].match(/^[\s]*\d+[.)] /)) {
            const nextIndent = (lines[k].match(/^([\s]*)/)[1] || "").replace(/\t/g, "  ").length;
            if (nextIndent <= baseIndent || nextIndent - baseIndent >= 2) {
              i = k;
              continue;
            }
          }
        }
        break;
      }
      numListCounter++;
      elements.push({
        type: "numlist",
        items,
        listId: numListCounter,
        start,
        marker,
        line: startLine,
      });
      continue;
    }

    const paraStart = i;
    let paraLines = [line];
    i++;
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !lines[i].startsWith("#") &&
      !lines[i].startsWith("```") &&
      !lines[i].match(/^[\s]*[-*+] /) &&
      !lines[i].match(/^[\s]*\d+[.)] /) &&
      !lines[i].includes("|")
    ) {
      paraLines.push(lines[i]);
      i++;
    }
    elements.push({ type: "paragraph", content: paraLines.join(" "), line: paraStart });
  }

  return elements;
}
