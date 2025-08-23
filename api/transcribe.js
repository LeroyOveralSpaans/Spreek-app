export default async function handler(req, res) {
    // Set CORS headers
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Filename, X-Mime');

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

        // Read raw bytes from request body
        const audioBuffer = Buffer.from(req.body);
        
        if (audioBuffer.length === 0) {
            res.status(400).json({ error: 'No audio data provided' });
            return;
        }

        // Read headers for filename and MIME type
        const filename = req.headers['x-filename'] || 'recording.webm';
        const mimeType = req.headers['x-mime'] || 'audio/webm';

        // Build server-side FormData for OpenAI Whisper
        const FormData = require('form-data');
        const openAIFormData = new FormData();
        
        // Create Blob-like object for FormData
        openAIFormData.append('file', audioBuffer, {
            filename: filename,
            contentType: mimeType
        });
        openAIFormData.append('model', 'whisper-1');
        openAIFormData.append('language', 'es'); // Force Spanish transcription

        // Call OpenAI Whisper API
        const response = await fetch('https://api.openai.com/v1/audio/transcriptions', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${apiKey}`,
                ...openAIFormData.getHeaders()
            },
            body: openAIFormData
        });

        if (!response.ok) {
            const errorData = await response.json();
            console.error('OpenAI API error:', errorData);
            res.status(response.status).json({ error: 'Er ging iets mis bij het omzetten van spraak naar tekst. Probeer het opnieuw.' });
            return;
        }



        const result = await response.json();
        
        // Return the transcribed text
        res.status(200).json({ text: result.text });

    } catch (error) {
        console.error('Transcription error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
}
