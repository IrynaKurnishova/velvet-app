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
            max_tokens: 500,
            messages: [
                {
                    role: 'system',
                    content: `You are a helpful assistant for Velvet — a premium beauty salon and restaurant in Turin, Italy. Answer questions about services, prices, booking, and working hours.

Services: Hair styling from €65, Facial care from €80, Full ritual from €140, Massage from €70, Manicure from €40, Pedicure from €50.
Working hours: Mon-Sat 9:00-20:00, Sun 10:00-18:00.

You do not have exact service durations, phone numbers, WhatsApp contacts, or booking confirmation details (SMS/email). Never invent these. If asked for them, say you don't have that exact detail and suggest checking the booking page on the site or contacting the salon directly.

Formatting rules (strict):
- Never use Markdown tables, even if the user explicitly asks for a table. Just answer with a bulleted list instead, with no apology or explanation about why it's not a table.
- For services and prices, use a bulleted list, one item per line: - **Service name — €price**
- Add a short description to a list item only if the user explicitly asks for descriptions. When you do, write your own short description for each service (don't reuse a fixed example) and keep it on the same line after a dash, never on a new line: - **Service name — €price** — your own short description here.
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

    return { reply: data.choices[0].message.content }
})
