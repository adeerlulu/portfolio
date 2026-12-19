const fs = require('fs');

const NOTION_TOKEN = process.env.NOTION_TOKEN;
const DATABASE_ID = process.env.NOTION_DATABASE_ID;

async function fetchNotionData() {
    const response = await fetch(`https://api.notion.com/v1/databases/${DATABASE_ID}/query`, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${NOTION_TOKEN}`,
            'Notion-Version': '2022-06-28',
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            sorts: [{ property: 'ID', direction: 'ascending' }]
        })
    });

    if (!response.ok) {
        const err = await response.text();
        throw new Error(`Notion API Error: ${response.status} ${err}`);
    }

    const data = await response.json();

    const projects = data.results.map(page => {
        const props = page.properties;
        const getText = (prop) => prop?.rich_text?.map(t => t.plain_text).join('') || '';
        const getTitle = (prop) => prop?.title?.map(t => t.plain_text).join('') || '';
        const getSelect = (prop) => prop?.select?.name || getText(prop);
        const getMultiSelect = (prop) => prop?.multi_select?.map(item => item.name) || [];

        const id = getText(props.ID);
        const detailsRaw = getText(props.Details);
        const details = detailsRaw ? detailsRaw.split(',').map(s => s.trim()).filter(Boolean) : [];

        return {
            id,
            title: getTitle(props.Title),
            category: getSelect(props.Category),
            image: getText(props.Image),
            tags: getMultiSelect(props.Tags),
            description: getText(props.Description),
            details,
            link: `works.html?id=${id}`
        };
    });

    const fileContent = `window.projectData = ${JSON.stringify(projects, null, 4)};\n`;
    fs.writeFileSync('data.js', fileContent, 'utf8');
    console.log(`Synced ${projects.length} projects to data.js`);
}

fetchNotionData().catch(err => {
    console.error(err);
    process.exit(1);
});
