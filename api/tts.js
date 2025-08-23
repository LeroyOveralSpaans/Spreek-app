export default async function handler(req, res) {
    // Set CORS headers
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    // Handle preflight requests
    if (req.method === 'OPTIONS') {
        res.status(200).end();
        return;
    }

    // Only allow POST requests
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }

    try {
        // Check for API key
        const apiKey = process.env.OPENAI_API_KEY;
        if (!apiKey) {
            res.status(500).json({ error: 'OpenAI API key not configured' });
            return;
        }

        // Parse request body
        const { text } = req.body;

        if (!text) {
            res.status(400).json({ error: 'Missing text parameter' });
            return;
        }

        // Normalize text for better TTS quality
        let normalizedText = text.trim()
            .replace(/\s+/g, ' ') // Collapse multiple spaces
            .replace(/([.!?])\s*([A-Z])/g, '$1 $2'); // Ensure space after punctuation
        
        // Ensure text ends with proper punctuation
        if (!/[.!?…]$/.test(normalizedText)) {
            normalizedText += '.';
        }

        // Apply Castilian Spanish pronunciation using SSML/IPA
        // Convert z, ce, ci to IPA θ (interdental fricative like English "th")
        let castilianText = normalizedText;
        
        // Apply SSML/IPA transformations for Castilian pronunciation
        castilianText = castilianText
            // Convert 'z' to IPA θ (interdental fricative)
            .replace(/\b([Zz])([a-zA-Z]*)\b/g, '<phoneme alphabet="ipa" ph="θ$2">$1$2</phoneme>')
            // Convert 'ce' to IPA θe
            .replace(/\b([Cc])(e[a-zA-Z]*)\b/g, '<phoneme alphabet="ipa" ph="θe$2">$1e$2</phoneme>')
            // Convert 'ci' to IPA θi
            .replace(/\b([Cc])(i[a-zA-Z]*)\b/g, '<phoneme alphabet="ipa" ph="θi$2">$1i$2</phoneme>')
            // Convert 'Ce' to IPA θe (uppercase)
            .replace(/\b([Cc])(e[a-zA-Z]*)\b/g, '<phoneme alphabet="ipa" ph="θe$2">$1e$2</phoneme>')
            // Convert 'Ci' to IPA θi (uppercase)
            .replace(/\b([Cc])(i[a-zA-Z]*)\b/g, '<phoneme alphabet="ipa" ph="θi$2">$1i$2</phoneme>');

        // Wrap in SSML with Castilian Spanish language hint
        const ssmlText = `<speak xml:lang="es-ES">${castilianText}</speak>`;

        // Call OpenAI TTS API with gpt-4o-mini-tts
        const response = await fetch('https://api.openai.com/v1/audio/speech', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${apiKey}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                model: 'gpt-4o-mini-tts',
                input: ssmlText,
                voice: 'nova',
                response_format: 'mp3',
                speed: 1.0
            })
        });

        if (!response.ok) {
            const errorData = await response.json();
            console.error('OpenAI TTS API error:', errorData);
            res.status(response.status).json({ error: 'TTS request failed' });
            return;
        }

        // Get the audio buffer
        const audioBuffer = await response.arrayBuffer();

        // Set response headers for MP3
        res.setHeader('Content-Type', 'audio/mpeg');
        res.setHeader('Content-Length', audioBuffer.byteLength);
        res.setHeader('Cache-Control', 'no-cache');

        // Send the raw MP3 bytes
        res.status(200).send(Buffer.from(audioBuffer));

    } catch (error) {
        console.error('TTS error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
}
