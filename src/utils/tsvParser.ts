
export const parseTSV = (tsvContent: string): Record<string, string> => {
    const mapping: Record<string, string> = {};
    const lines = tsvContent.split(/\r?\n/);

    lines.forEach(line => {
        if (!line.trim()) return;
        const parts = line.split('\t');
        if (parts.length >= 2) {
            const fileName = parts[0].trim();
            // Handle explicit \n in text: convert literal "\n" to real newline
            let text = parts[1].trim().replace(/\\n/g, '\n');
            mapping[fileName] = text;
        }
    });

    return mapping;
};
