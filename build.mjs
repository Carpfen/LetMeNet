import { readdir, readFile } from 'node:fs/promises';
import { basename } from 'node:path';


export const outputDir = "out";


export async function getLanguages() {
    return (await readdir('src/languages', { withFileTypes: true }))
        .map((entry) => basename(entry.name, '.json'));
}


export function fillHtmlMeta(html, version) {
    html = html.replaceAll('{{version}}', version);
    html = html.replaceAll('{{year}}', new Date().getFullYear());
    return html;
}


export async function fillHtmlLanguage(html, language) {
    for(const [key, value] of Object.entries(JSON.parse(await readFile('src/languages/' + language + ".json", 'utf8')))) {
        html = html.replaceAll('{{' + key + '}}', value);
    }
    return html;
}