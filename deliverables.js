/* Ndaje Office exports. Documents are assembled on the user's device. */
(function (root) {
  "use strict";
  const clean = (v) => String(v == null ? "" : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "");
  const xml = (v) => clean(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
  const decl = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const relNS = "http://schemas.openxmlformats.org/package/2006/relationships";
  const officeNS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const ctNS = "http://schemas.openxmlformats.org/package/2006/content-types";
  const sheetNS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const pNS = "http://schemas.openxmlformats.org/presentationml/2006/main";
  const aNS = "http://schemas.openxmlformats.org/drawingml/2006/main";
  const list = (v, max) => Array.isArray(v) ? v.slice(0, max) : [];
  const filename = (v) => clean(v).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "ndaje";
  const rels = (items) => decl + '<Relationships xmlns="' + relNS + '">' + items.map((r) =>
    '<Relationship Id="' + xml(r[0]) + '" Type="' + officeNS + '/' + xml(r[1]) + '" Target="' + xml(r[2]) + '"/>').join("") + '</Relationships>';
  const types = (items) => decl + '<Types xmlns="' + ctNS + '"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
    items.map((r) => '<Override PartName="/' + xml(r[0]) + '" ContentType="application/vnd.openxmlformats-officedocument.' + xml(r[1]) + '+xml"/>').join("") + '</Types>';
  function put(zip, path, value) { zip.file(path, value); }
  function colName(n) {
    let s = ""; for (n++; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s;
    return s;
  }
  function validFormula(f) {
    if (typeof f !== "string" || f.length > 250 || !/^[A-Z0-9 .,:()+\-*/%$=<>]+$/i.test(f)) return false;
    const words = f.match(/[A-Z_][A-Z_0-9]*/gi) || [];
    return words.every((w) => /^[A-Z]{1,3}[1-9][0-9]{0,5}$/i.test(w) || /^(SUM|AVERAGE|MIN|MAX|ROUND|IF|COUNT|COUNTA)$/i.test(w));
  }
  // Evaluate the small, local formula language used in generated workbooks.
  // Values are recalculated from cells so model-provided totals cannot become cached results.
  function calculator(rows) {
    const cache = new Map(), visiting = new Set();
    function cell(row, col) {
      if (row < 0 || row >= rows.length || col < 0 || col >= 30) throw new Error("Référence hors feuille");
      const key = row + ":" + col, value = rows[row]?.[col];
      if (cache.has(key)) return cache.get(key);
      if (visiting.has(key)) throw new Error("Référence circulaire");
      if (typeof value === "number" && Number.isFinite(value)) return value;
      if (!value || typeof value !== "object" || !value.formula) return 0;
      if (!validFormula(value.formula)) throw new Error("Formule invalide");
      visiting.add(key);
      try {
        const source = value.formula.replace(/^=/, "").replace(/\$/g, "").toUpperCase();
        const tokens = source.match(/[A-Z]+[0-9]+|[A-Z]+|(?:\d+\.?\d*|\.\d+)|[()+\-*/%,:=<>]/g) || [];
        if (tokens.join("") !== source.replace(/\s/g, "")) throw new Error("Formule invalide");
        let pos = 0;
        const take = (t) => tokens[pos] === t ? (pos++, true) : false;
        const scalar = (v) => { if (Array.isArray(v) || !Number.isFinite(v)) throw new Error("Valeur invalide"); return v; };
        function address(t) {
          const m = /^([A-Z]{1,3})([1-9][0-9]*)$/.exec(t || "");
          if (!m) throw new Error("Référence invalide");
          let col = 0; for (const c of m[1]) col = col * 26 + c.charCodeAt(0) - 64;
          return [Number(m[2]) - 1, col - 1];
        }
        function primary() {
          if (take("(")) { const v = comparison(); if (!take(")")) throw new Error("Parenthèse manquante"); return v; }
          const t = tokens[pos++];
          if (!t) throw new Error("Formule incomplète");
          if (/^(?:\d+\.?\d*|\.\d+)$/.test(t)) return Number(t);
          if (/^[A-Z]+[0-9]+$/.test(t)) {
            const [r,c] = address(t);
            if (!take(":")) return cell(r,c);
            const [r2,c2] = address(tokens[pos++]);
            if (r2 < r || c2 < c || (r2-r+1)*(c2-c+1) > 7500) throw new Error("Plage invalide");
            const values = [];
            for (let y=r; y<=r2; y++) for (let x=c; x<=c2; x++) values.push(cell(y,x));
            return values;
          }
          if (!/^(SUM|AVERAGE|MIN|MAX|ROUND|IF|COUNT|COUNTA)$/.test(t) || !take("(")) throw new Error("Fonction inconnue");
          const args = [];
          if (!take(")")) {
            do { args.push(comparison()); } while (take(","));
            if (!take(")")) throw new Error("Parenthèse manquante");
          }
          const a = args.flat();
          if (t === "SUM") return a.reduce((x,y) => x+y, 0);
          if (t === "AVERAGE" && a.length) return a.reduce((x,y) => x+y, 0)/a.length;
          if (t === "MIN" && a.length) return Math.min(...a);
          if (t === "MAX" && a.length) return Math.max(...a);
          if (t === "COUNT" || t === "COUNTA") return a.length;
          if (t === "ROUND" && args.length === 2) { const p = Math.max(-12, Math.min(12, Math.trunc(scalar(args[1])))); return Math.round((scalar(args[0])+Number.EPSILON)*10**p)/10**p; }
          if (t === "IF" && args.length === 3) return scalar(args[0]) ? scalar(args[1]) : scalar(args[2]);
          throw new Error("Arguments invalides");
        }
        function unary() {
          if (take("+")) return scalar(unary());
          if (take("-")) return -scalar(unary());
          let v = primary(); while (take("%")) v = scalar(v)/100; return v;
        }
        function product() {
          let v = unary();
          while (tokens[pos] === "*" || tokens[pos] === "/") {
            const op = tokens[pos++], right = scalar(unary()); v = op === "*" ? scalar(v)*right : scalar(v)/right;
          }
          return v;
        }
        function sum() {
          let v = product();
          while (tokens[pos] === "+" || tokens[pos] === "-") {
            const op = tokens[pos++], right = scalar(product()); v = op === "+" ? scalar(v)+right : scalar(v)-right;
          }
          return v;
        }
        function comparison() {
          let v = sum();
          if (["=", "<", ">"].includes(tokens[pos])) {
            let op = tokens[pos++]; if ((op === "<" || op === ">") && take("=")) op += "=";
            else if (op === "<" && take(">")) op = "<>";
            const a = scalar(v), b = scalar(sum());
            v = Number(op === "=" ? a===b : op === "<" ? a<b : op === ">" ? a>b : op === "<=" ? a<=b : op === ">=" ? a>=b : a!==b);
          }
          return v;
        }
        const result = scalar(comparison());
        if (pos !== tokens.length) throw new Error("Formule invalide");
        cache.set(key, result); return result;
      } finally { visiting.delete(key); }
    }
    return cell;
  }
  function workbook(zip, spec) {
    const input = list(spec.sheets, 12);
    if (!input.length) throw new Error("Le classeur ne contient aucune feuille.");
    const used = new Set(), sheets = input.map((s, i) => {
      let base = clean(s.name || "Feuille " + (i + 1)).replace(/[\\/?*\[\]:]/g, " ").replace(/^'+|'+$/g, "").trim().slice(0, 27) || "Feuille";
      let name = base, k = 2; while (used.has(name.toLowerCase())) name = base + " " + k++;
      used.add(name.toLowerCase()); return { name, rows: list(s.rows, 250).map((r) => list(r, 30)) };
    });
    put(zip, "[Content_Types].xml", types([["xl/workbook.xml", "spreadsheetml.sheet.main"], ["xl/styles.xml", "spreadsheetml.styles"]]
      .concat(sheets.map((_, i) => ["xl/worksheets/sheet" + (i + 1) + ".xml", "spreadsheetml.worksheet"]))));
    put(zip, "_rels/.rels", rels([["rId1", "officeDocument", "xl/workbook.xml"]]));
    put(zip, "xl/workbook.xml", decl + '<workbook xmlns="' + sheetNS + '" xmlns:r="' + officeNS + '"><sheets>' +
      sheets.map((s, i) => '<sheet name="' + xml(s.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join("") +
      '</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>');
    put(zip, "xl/_rels/workbook.xml.rels", rels(sheets.map((_, i) => ["rId" + (i + 1), "worksheet", "worksheets/sheet" + (i + 1) + ".xml"])
      .concat([["rIdStyles", "styles", "styles.xml"]])));
    put(zip, "xl/styles.xml", decl + '<styleSheet xmlns="' + sheetNS + '"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>' +
      '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF365D59"/><bgColor indexed="64"/></patternFill></fill></fills>' +
      '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');
    sheets.forEach((s, i) => {
      const calculate = calculator(s.rows);
      const width = Math.max(1, ...s.rows.map((r) => r.length));
      const cols = Array.from({ length: width }, (_, j) => {
        const lengths = s.rows.map((r) => clean(typeof r[j] === "object" ? "" : r[j]).length);
        return '<col min="' + (j + 1) + '" max="' + (j + 1) + '" width="' + Math.min(55, Math.max(13, ...lengths.map((n) => n + 2))) + '" customWidth="1"/>';
      }).join("");
      const rows = s.rows.map((r, ri) => '<row r="' + (ri + 1) + '">' + r.map((v, ci) => {
        const ref = colName(ci) + (ri + 1), style = ri === 0 ? ' s="1"' : "";
        if (v && typeof v === "object" && typeof v.formula === "string") {
          try {
            const result = calculate(ri, ci), f = v.formula.replace(/^=/, "");
            return '<c r="' + ref + '"' + style + '><f>' + xml(f) + '</f><v>' + result + '</v></c>';
          } catch {
            return '<c r="' + ref + '"' + style + ' t="inlineStr"><is><t>' + xml("=" + v.formula.replace(/^=/, "")) + '</t></is></c>';
          }
        }
        if (typeof v === "number" && Number.isFinite(v)) return '<c r="' + ref + '"' + style + '><v>' + v + '</v></c>';
        return '<c r="' + ref + '"' + style + ' t="inlineStr"><is><t xml:space="preserve">' + xml(typeof v === "object" && v ? (v.text || "") : v) + '</t></is></c>';
      }).join("") + '</row>').join("");
      put(zip, "xl/worksheets/sheet" + (i + 1) + ".xml", decl + '<worksheet xmlns="' + sheetNS + '"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>' + cols + '</cols><sheetData>' + rows + '</sheetData></worksheet>');
    });
  }
  function group() {
    return '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
  }
  function shape(id, name, x, y, w, h, paragraphs, size, color, bold) {
    const ps = paragraphs.map((t) => '<a:p><a:pPr marL="0" indent="0"><a:spcAft><a:spcPts val="900"/></a:spcAft></a:pPr><a:r><a:rPr lang="fr-FR" sz="' + size + '"' + (bold ? ' b="1"' : "") + '><a:solidFill><a:srgbClr val="' + color + '"/></a:solidFill><a:latin typeface="Aptos"/></a:rPr><a:t>' + xml(t) + '</a:t></a:r><a:endParaRPr lang="fr-FR"/></a:p>').join("");
    return '<p:sp><p:nvSpPr><p:cNvPr id="' + id + '" name="' + xml(name) + '"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="' + x + '" y="' + y + '"/><a:ext cx="' + w + '" cy="' + h + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln><a:noFill/></a:ln></p:spPr><p:txBody><a:bodyPr wrap="square"/><a:lstStyle/>' + ps + '</p:txBody></p:sp>';
  }
  function chunks(text, limit) {
    const words = clean(text).split(/\s+/).filter(Boolean), out = []; let line = "";
    words.forEach((w) => { if (line && (line + " " + w).length > limit) { out.push(line); line = ""; } line += (line ? " " : "") + w; });
    if (line) out.push(line); return out;
  }
  function presentation(zip, spec) {
    const input = list(spec.slides, 35);
    if (!input.length) throw new Error("La présentation ne contient aucune diapositive.");
    const slides = [];
    input.forEach((s) => {
      const bullets = list(s.bullets, 12).flatMap((b) => chunks(b, 135));
      const title = clean(s.title || spec.title || "Présentation").slice(0, 110);
      if (!bullets.length) slides.push({ title, bullets: [] });
      for (let i = 0; i < bullets.length; i += 4) slides.push({ title: title + (i ? " · suite" : ""), bullets: bullets.slice(i, i + 4) });
    });
    const ns = ' xmlns:p="' + pNS + '" xmlns:a="' + aNS + '" xmlns:r="' + officeNS + '"';
    put(zip, "[Content_Types].xml", types([["ppt/presentation.xml", "presentationml.presentation.main"],
      ["ppt/slideMasters/slideMaster1.xml", "presentationml.slideMaster"], ["ppt/slideLayouts/slideLayout1.xml", "presentationml.slideLayout"],
      ["ppt/theme/theme1.xml", "theme"]].concat(slides.map((_, i) => ["ppt/slides/slide" + (i + 1) + ".xml", "presentationml.slide"]))));
    put(zip, "_rels/.rels", rels([["rId1", "officeDocument", "ppt/presentation.xml"]]));
    put(zip, "ppt/presentation.xml", decl + '<p:presentation' + ns + '><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rIdMaster"/></p:sldMasterIdLst><p:sldIdLst>' +
      slides.map((_, i) => '<p:sldId id="' + (256 + i) + '" r:id="rId' + (i + 1) + '"/>').join("") +
      '</p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>');
    put(zip, "ppt/_rels/presentation.xml.rels", rels([["rIdMaster", "slideMaster", "slideMasters/slideMaster1.xml"]]
      .concat(slides.map((_, i) => ["rId" + (i + 1), "slide", "slides/slide" + (i + 1) + ".xml"]))));
    put(zip, "ppt/slideMasters/slideMaster1.xml", decl + '<p:sldMaster' + ns + '><p:cSld name="Ndaje"><p:spTree>' + group() + '</p:spTree></p:cSld>' +
      '<p:clrMap accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" bg1="lt1" bg2="lt2" folHlink="folHlink" hlink="hlink" tx1="dk1" tx2="dk2"/>' +
      '<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rIdLayout"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>');
    put(zip, "ppt/slideMasters/_rels/slideMaster1.xml.rels", rels([["rIdLayout", "slideLayout", "../slideLayouts/slideLayout1.xml"], ["rIdTheme", "theme", "../theme/theme1.xml"]]));
    put(zip, "ppt/slideLayouts/slideLayout1.xml", decl + '<p:sldLayout' + ns + ' type="blank" preserve="1"><p:cSld name="Vide"><p:spTree>' + group() + '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>');
    put(zip, "ppt/slideLayouts/_rels/slideLayout1.xml.rels", rels([["rIdMaster", "slideMaster", "../slideMasters/slideMaster1.xml"]]));
    const colors = { dk1:"252536", lt1:"FFFFFF", dk2:"365D59", lt2:"F5F1E8", accent1:"365D59", accent2:"B56E55", accent3:"736488", accent4:"C3A56D", accent5:"6F8F91", accent6:"9A796A", hlink:"365D59", folHlink:"736488" };
    const fill = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
    const line = '<a:ln w="12700">' + fill + '<a:prstDash val="solid"/></a:ln>';
    const fonts = '<a:latin typeface="Aptos"/><a:ea typeface=""/><a:cs typeface=""/>';
    put(zip, "ppt/theme/theme1.xml", decl + '<a:theme xmlns:a="' + aNS + '" name="Ndaje"><a:themeElements><a:clrScheme name="Ndaje">' +
      Object.keys(colors).map((k) => '<a:' + k + '><a:srgbClr val="' + colors[k] + '"/></a:' + k + '>').join("") +
      '</a:clrScheme><a:fontScheme name="Ndaje"><a:majorFont>' + fonts + '</a:majorFont><a:minorFont>' + fonts + '</a:minorFont></a:fontScheme>' +
      '<a:fmtScheme name="Ndaje"><a:fillStyleLst>' + fill.repeat(3) + '</a:fillStyleLst><a:lnStyleLst>' + line.repeat(3) + '</a:lnStyleLst><a:effectStyleLst>' +
      '<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3) + '</a:effectStyleLst><a:bgFillStyleLst>' + fill.repeat(3) + '</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>');
    slides.forEach((s, i) => {
      const body = s.bullets.map((b) => "•  " + b);
      const tree = group() + shape(2, "Repère", 650000, 300000, 10500000, 350000, ["NDAJE  /  " + clean(spec.title || "Présentation").slice(0, 70)], 1100, "365D59", true) +
        shape(3, "Titre", 650000, 850000, 10900000, 1250000, [s.title], 3000, "252536", true) +
        shape(4, "Contenu", 750000, 2250000, 10500000, 3750000, body.length ? body : [" "], 1900, "373745", false) +
        shape(5, "Page", 650000, 6350000, 10500000, 300000, [String(i + 1).padStart(2, "0") + "  /  " + slides.length], 1000, "365D59", true);
      put(zip, "ppt/slides/slide" + (i + 1) + ".xml", decl + '<p:sld' + ns + '><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="F8F5EE"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree>' + tree + '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>');
      put(zip, "ppt/slides/_rels/slide" + (i + 1) + ".xml.rels", rels([["rIdLayout", "slideLayout", "../slideLayouts/slideLayout1.xml"]]));
    });
  }
  async function word(spec, load) {
    await load("./vendor/docx.js");
    const { Document, Packer, Paragraph, HeadingLevel, Table, TableRow, TableCell, WidthType } = root.docx;
    const p = (text, opts) => new Paragraph({ text: clean(text), spacing: { after: 130 }, ...opts });
    const children = [p(spec.title || "Document Ndaje", { heading: HeadingLevel.TITLE })];
    if (spec.subtitle) children.push(p(spec.subtitle));
    list(spec.sections, 50).forEach((s) => {
      children.push(p(s.heading || "Section", { heading: HeadingLevel.HEADING_1, spacing: { before: 240, after: 100 } }));
      list(s.paragraphs, 80).forEach((t) => children.push(p(t)));
      list(s.bullets, 50).forEach((t) => children.push(p(t, { bullet: { level: 0 } })));
      const rows = list(s.rows, 150).map((r) => new TableRow({ children: list(r, 15).map((v) => new TableCell({ children: [p(v)] })) }));
      if (rows.length) children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows }));
    });
    return Packer.toBlob(new Document({ sections: [{ children }] }));
  }
  async function build(kind, spec, load) {
    if (!spec || typeof spec !== "object") throw new Error("Contenu du livrable invalide.");
    if (kind === "word") return { blob: await word(spec, load), name: filename(spec.title) + ".docx" };
    if (!["excel", "powerpoint"].includes(kind)) throw new Error("Format inconnu.");
    await load("./vendor/jszip.js");
    const zip = new root.JSZip();
    if (kind === "excel") workbook(zip, spec); else presentation(zip, spec);
    const ext = kind === "excel" ? "xlsx" : "pptx";
    const mime = kind === "excel" ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "application/vnd.openxmlformats-officedocument.presentationml.presentation";
    return { blob: await zip.generateAsync({ type: "blob", mimeType: mime, compression: "DEFLATE" }), name: filename(spec.title) + "." + ext };
  }
  root.NdajeFiles = { build, filename };
})(typeof window !== "undefined" ? window : globalThis);
