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

        // Get the audio file from the request
        const formData = await req.formData();
        const audioFile = formData.get('audio');

        if (!audioFile) {
            res.status(400).json({ error: 'No audio file provided' });
            return;
        }

        // Convert the file to a buffer
        const audioBuffer = Buffer.from(await audioFile.arrayBuffer());

        // Determine file type and extension
        let fileExtension = 'webm';
        let mimeType = 'audio/webm';
        
        if (audioFile.type.includes('mp4') || audioFile.name?.includes('.mp4')) {
            fileExtension = 'mp4';
            mimeType = 'audio/mp4';
        } else if (audioFile.type.includes('webm') || audioFile.name?.includes('.webm')) {
            fileExtension = 'webm';
            mimeType = 'audio/webm';
        }

        // Create form data for OpenAI with explicit Spanish language hint
        const openAIFormData = new FormData();
        openAIFormData.append('file', new Blob([audioBuffer], { type: mimeType }), `audio.${fileExtension}`);
        openAIFormData.append('model', 'whisper-1');
        openAIFormData.append('language', 'es'); // Force Spanish transcription
        
        // Let the browser handle Content-Type automatically for FormData

        // Call OpenAI Whisper API
        const response = await fetch('https://api.openai.com/v1/audio/transcriptions', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${apiKey}`
            },
            body: openAIFormData
        });

        if (!response.ok) {
            const errorData = await response.json();
            console.error('OpenAI API error:', errorData);
            res.status(response.status).json({ error: 'Transcription failed' });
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
