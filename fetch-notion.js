const fs = require('fs');
const path = require('path');

const NOTION_TOKEN = process.env.NOTION_TOKEN;
const DATABASE_ID = process.env.NOTION_DATABASE_ID;
const IMAGE_DIR = path.join('images', 'notion');

function getExtension(fileUrl, fallbackName = '') {
    try {
        const pathname = new URL(fileUrl).pathname;
        const ext = path.extname(pathname).toLowerCase();
        if (['.jpg', '.jpeg', '.png', '.webp', '.gif', '.svg'].includes(ext)) {
            return ext;
        }
    } catch {}
    const nameExt = path.extname(fallbackName).toLowerCase();
    if (['.jpg', '.jpeg', '.png', '.webp', '.gif', '.svg'].includes(nameExt)) {
        return nameExt;
    }
    return '.jpg';
}

async function downloadImage(fileObj, baseName) {
    if (!fileObj) return '';
    if (fileObj.type === 'external') {
        return fileObj.external?.url || '';
    }
    const url = fileObj.file?.url;
    if (!url) return '';

    const ext = getExtension(url, fileObj.name);
    const fileName = `${baseName}${ext}`;
    const localPath = path.join(IMAGE_DIR, fileName);

    const res = await fetch(url);
    if (!res.ok) {
        throw new Error(`Failed to download image (${fileName}): ${res.status}`);
    }
    const buffer = Buffer.from(await res.arrayBuffer());
    fs.writeFileSync(localPath, buffer);

    return `images/notion/${fileName}`;
}

async function fetchNotionData() {
    const response = await fetch(`https://api.notion.com/v1/databases/${DATABASE_ID}/query`, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${NOTION_TOKEN}`,
            'Notion-Version': '2022-06-28',
            'Content-Type': 'application/json'
        },
body: JSON.stringify({
            sorts: [
                { property: 'Order', direction: 'ascending' },
                { property: 'ID', direction: 'ascending' }
            ]
        })
    });

    if (!response.ok) {
        const err = await response.text();
        throw new Error(`Notion API Error: ${response.status} ${err}`);
    }

    const data = await response.json();

    fs.rmSync(IMAGE_DIR, { recursive: true, force: true });
    fs.mkdirSync(IMAGE_DIR, { recursive: true });

    const projects = [];
    for (let i = 0; i < data.results.length; i++) {
        const page = data.results[i];
        const props = page.properties;
        const getText = (prop) => prop?.rich_text?.map(t => t.plain_text).join('') || '';
        const getTitle = (prop) => prop?.title?.map(t => t.plain_text).join('') || '';
        const getSelect = (prop) => prop?.select?.name || getText(prop);
        const getMultiSelect = (prop) => prop?.multi_select?.map(item => item.name) || [];

        const id = getText(props.ID) || `work-${i + 1}`;
        const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '_');

        let image = '';
        if (props.Image?.type === 'files' && props.Image.files.length > 0) {
            image = await downloadImage(props.Image.files[0], `${safeId}-cover`);
        } else {
            image = getText(props.Image);
        }

        let details = [];
        if (props.Details?.type === 'files' && props.Details.files.length > 0) {
            for (let j = 0; j < props.Details.files.length; j++) {
                const detailPath = await downloadImage(props.Details.files[j], `${safeId}-d-${j + 1}`);
                if (detailPath) details.push(detailPath);
            }
        } else {
            const detailsRaw = getText(props.Details);
            details = detailsRaw ? detailsRaw.split(',').map(s => s.trim()).filter(Boolean) : [];
        }
if (image && !details.includes(image)) {
            details.unshift(image);
        }
        projects.push({
            id,
            title: getTitle(props.Title),
            category: getSelect(props.Category),
            image,
            tags: getMultiSelect(props.Tags),
            description: getText(props.Description),
            details,
            link: `works.html?id=${id}`
        });
    }

    const fileContent = `window.projectData = ${JSON.stringify(projects, null, 4)};\n`;
    fs.writeFileSync('data.js', fileContent, 'utf8');
    console.log(`Synced ${projects.length} projects and images to data.js`);
}

fetchNotionData().catch(err => {
    console.error(err);
    process.exit(1);
});
