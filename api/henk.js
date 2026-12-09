export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'API key niet geconfigureerd' });
  }

  try {
    const { messages, system, max_tokens, temperature } = req.body;

    // Henkie stuurt niets extra's mee (blijft 1024). Het Lab vraagt meer ruimte voor een antwoord met uitleg.
    const maxTok = Math.min(Math.max(parseInt(max_tokens) || 1024, 256), 4096);
    const body = { model: 'claude-sonnet-5-5', max_tokens: maxTok, system: system, messages: messages };
    if (typeof temperature === 'number') body.temperature = Math.min(Math.max(temperature, 0), 1);

    const call = (b) => fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify(b)
    });

    let response = await call(body);
    let data = await response.json();

    // Als de 1-uurs cache (ttl) geweigerd wordt: opnieuw met de standaard 5-minuten cache
    if (!response.ok && Array.isArray(system) && /cache_control|ttl/i.test(data.error?.message || '')) {
      const zonderTtl = system.map(blok => {
        if (blok && blok.cache_control) return { ...blok, cache_control: { type: 'ephemeral' } };
        return blok;
      });
      response = await call({ ...body, system: zonderTtl });
      data = await response.json();
    }

    if (!response.ok) {
      return res.status(response.status).json({ error: data.error?.message || 'API fout' });
    }

    return res.status(200).json(data);

  } catch (err) {
    return res.status(500).json({ error: 'Server fout: ' + err.message });
  }
}
