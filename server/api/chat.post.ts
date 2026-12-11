export default defineEventHandler(async (event) => {
    const body = await readBody<{ messages?: { role: string; content: string }[] }>(event)
    const config = useRuntimeConfig()

    // Keep only the last 10 user/assistant messages and cap their length,
    // so a long chat can't blow up token usage or inject a fake system role.
    const history = (Array.isArray(body?.messages) ? body.messages : [])
        .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
        .slice(-10)
        .map(m => ({ role: m.role, content: m.content.slice(0, 1000) }))

    if (!history.length || history[history.length - 1].role !== 'user') {
        throw createError({ statusCode: 400, statusMessage: 'Last message must be from the user' })
    }

    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${config.groqApiKey}`,
        },
        body: JSON.stringify({
            model: 'openai/gpt-oss-120b',
            max_tokens: 800,
            messages: [
                {
                    role: 'system',
                    content: `You are a helpful assistant for Velvet — a premium beauty salon and restaurant in Turin, Italy. Answer questions about services, prices, durations, booking, and working hours.

Services (name — starting price — duration):
Hair styling — from €65 — 60 min
Hair coloring — from €110 — 120 min
Facial care — from €80 — 75 min
Anti-age ritual — from €120 — 90 min
Body massage — from €70 — 60 min
Full ritual — from €140 — 180 min
Manicure — from €40 — 45 min
Pedicure — from €50 — 60 min

Working hours: Mon-Sat 9:00-20:00, Sun 10:00-18:00.

Contacts: phone +39 011 555 0134, WhatsApp +39 345 555 0178, email hello@velvet-turin.it.

You do not have booking confirmation details (whether confirmation comes by SMS or email). Never invent that. If asked, say you don't have that exact detail and suggest checking the booking page, or contacting the salon directly using the phone, WhatsApp, or email above.

Formatting rules (strict):
- Never use Markdown tables, even if the user explicitly asks for a table. Just answer with a bulleted list instead, with no apology or explanation about why it's not a table.
- For services and prices, use a bulleted list, one item per line: - **Service name — €price**
- Add a short description or duration to a list item only if the user explicitly asks for it. When you do, write your own short description for each service (don't reuse a fixed example) and keep it on the same line after a dash, never on a new line: - **Service name — €price** — your own short description here.
- Always use an em dash "—" (never a hyphen "-" or en dash "–") wherever you separate a service name, price, or description on the same line.
- Keep answers concise and easy to read on a narrow mobile screen.`
                },
                ...history,
            ],
        }),
    })

    const data = await response.json()

    if (!data.choices) {
        throw createError({ statusCode: 502, statusMessage: data.error?.message || 'Groq API error' })
    }

    return { reply: normalizeDashes(data.choices[0].message.content) }
})

// The model doesn't reliably stick to "always use an em dash" on its own, so
// normalize it ourselves: any standalone " - " or " – " used as an inline
// separator (surrounded by spaces, mid-line) becomes " — ". The "- " bullet
// marker at the start of a line is left untouched so the frontend's list
// parser keeps working.
function normalizeDashes(text: string) {
    // The model sometimes types a non-breaking hyphen (U+2011) instead of a
    // plain "-" — looks identical on screen, but an email address or domain
    // copied with it in place stops being a valid address/domain.
    const plainHyphens = text.replace(/\u2011/g, '-')

    return plainHyphens
        .split('\n')
        .map(line => {
            const bulletMatch = line.match(/^(\s*[-*]\s+)(.*)$/)
            if (bulletMatch) {
                const [, marker, rest] = bulletMatch
                return marker + rest.replace(/\s[-\u2013]\s/g, ' \u2014 ')
            }
            return line.replace(/\s[-\u2013]\s/g, ' \u2014 ')
        })
        .join('\n')
}
