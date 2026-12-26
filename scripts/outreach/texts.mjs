/**
 * The fixed partner mails: Spanish for places in Spain, English for Dubai (tested in
 * src/lib/bun-tests/outreach-replies.test.ts).
 *
 * One small request that is easy to do (Bruno, 26 Dec 2026): paste a ready-made sentence with
 * our link on a page they already have. Goal: a link for every 10 to 20 mails, about 5 a month.
 */
const SITE = "https://gold-estates.com";
const NAME = "Gold Estates | International Investments";

const esc = (s) =>
  String(s).replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
  );
const a = (url, label = url) => `<a href="${esc(url)}" style="color:#73643a;">${esc(label)}</a>`;

/** The sentence to paste, with our name as the link. */
export function sentence(lang, town) {
  return lang === "es"
    ? {
        before: `¿Busca una vivienda en ${town}? `,
        after: " acompaña a compradores belgas y neerlandeses.",
      }
    : {
        before: `Looking for a home in ${town}? `,
        after: " guides Belgian and Dutch buyers.",
      };
}

const PRO = {
  notaris: ["una notaría", "notary"],
  advocaat: ["un despacho de abogados", "law firm"],
};

const TEXT = {
  es: (m, town, pro) => ({
    subject: `${m.name} en gold-estates.com`,
    hello: `Hola, equipo de ${m.name}:`,
    first: [
      `Soy Bruno De Troch, fundador de ${NAME}, una agencia inmobiliaria belga con equipo en Bélgica, España y Dubái. ${
        pro
          ? `Muchos de nuestros clientes compran una vivienda en ${town} y nos piden ${pro[0]} de confianza en la zona.`
          : `Nuestros clientes suelen pasar unos días en ${town} para visitar viviendas y nos preguntan dónde alojarse, dónde comer y qué ver.`
      }`,
      [
        "Por eso nos gustaría recomendarles en nuestra web, con un enlace a la suya. Aquí tienen un ejemplo, que todavía no es público: ",
        "PAGE",
        ".",
      ],
    ],
    ask: "A cambio les pedimos una sola cosa: copiar esta frase, con el enlace, en una página que ya tengan (por ejemplo «Entorno», «Recomendaciones» o «Colaboradores»):",
    why: "No es publicidad y no cuesta nada. Es una recomendación mutua que ayuda a que las dos webs se encuentren mejor en Google y en los asistentes de IA.",
    next: "¿Les parece bien? Respondan simplemente «sí» y publicamos su página. Si quieren cambiar el texto o añadir fotos, también pueden decírnoslo.",
    stop: "¿No les interesa? Respondan «stop» y no volveremos a escribirles.",
    again: [
      "Les escribí la semana pasada. El ejemplo de su página en nuestra web sigue preparado: ",
      "PAGE",
      ".",
    ],
    againAsk:
      "Colaborar es muy sencillo. Basta con copiar esta frase, con el enlace, en una página que ya tengan:",
    againNext:
      "Con un «sí» publicamos su página. Si prefieren no participar, no pasa nada: no volveremos a escribirles sobre este tema.",
  }),
  en: (m, town, pro) => ({
    subject: `${m.name} on gold-estates.com`,
    hello: `Dear ${m.name} team,`,
    first: [
      `My name is Bruno De Troch, founder of ${NAME}, a Belgian real estate agency with a team in Belgium, Spain and Dubai. ${
        pro
          ? `Many of our clients buy a home in ${town} and ask us for a trusted local ${pro[1]}.`
          : `Our clients often spend a few days in ${town} to view homes, and they ask us where to stay, eat and what to see.`
      }`,
      [
        "That is why we would like to recommend you on our website, with a link to yours. Here is an example, which is not public yet: ",
        "PAGE",
        ".",
      ],
    ],
    ask: 'In return we ask just one thing: paste this sentence, with the link, on a page you already have (for example "Surroundings", "Recommendations" or "Partners"):',
    why: "It is not advertising and it costs nothing. It is a mutual recommendation that helps both websites to be found more easily in Google and AI assistants.",
    next: 'Does that sound good? Simply reply "yes" and we put your page online. You can also tell us if you want to change the text or add photos.',
    stop: 'Not interested? Reply "stop" and we will not contact you again.',
    again: [
      "I wrote to you last week. The example of your page on our website is still ready: ",
      "PAGE",
      ".",
    ],
    againAsk:
      "Taking part is easy. Just paste this sentence, with the link, on a page you already have:",
    againNext:
      'With a "yes" we put your page online. If you prefer not to take part, no problem: we will not write to you about this again.',
  }),
};

/** The mail for one place; `publicUrl` turns a preview address into its public one. */
export function mailFor(m, publicUrl = (u) => u) {
  const lang = m.market === "ae" ? "en" : "es";
  const town = m.page_town ?? (lang === "es" ? "su zona" : "your area");
  const t = TEXT[lang](m, town, PRO[m.place_type ?? m.kind]);
  const page = publicUrl(m.preview[lang]);
  const s = sentence(lang, town);
  const again = m.step === 2;
  const blocks = again
    ? [t.hello, t.again, t.againAsk, "SENTENCE", t.why, t.againNext]
    : [t.hello, ...t.first, t.ask, "SENTENCE", t.why, t.next];
  const text = blocks.map((b) =>
    b === "SENTENCE"
      ? `${s.before}${NAME}${s.after}\n${SITE}`
      : Array.isArray(b)
        ? b.map((x) => (x === "PAGE" ? page : x)).join("")
        : b,
  );
  const html = blocks.map((b) =>
    b === "SENTENCE"
      ? `<p style="margin:0 0 12px;padding:10px 14px;border-left:3px solid #b5a268;background:#faf8f3;">${esc(s.before)}${a(SITE, NAME)}${esc(s.after)}</p>`
      : `<p style="margin:0 0 12px;">${Array.isArray(b) ? b.map((x) => (x === "PAGE" ? a(page) : esc(x))).join("") : esc(b)}</p>`,
  );
  if (!again) {
    text.push(t.stop);
    html.push(`<p style="margin:16px 0 0;font-size:11px;color:#6a6d72;">${esc(t.stop)}</p>`);
  }
  return {
    subject: again ? `Re: ${t.subject}` : t.subject,
    text: text.join("\n\n"),
    html: html.join("\n"),
  };
}
