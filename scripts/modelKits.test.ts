import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { listModelFiles } from '../src/client/render/three/modelFiles.ts';
import { content } from '../src/content/gameContent.ts';

// The game draws something plain in place of a missing file, so nobody might notice.
it('has a model for every file that the content names', () => {
    const files = listModelFiles(content);
    expect(files).toContain(content.tilesets.drownedHarbour.walls.pieces[0].file);
    const missing = files.filter(
        (file) => !existsSync(join(import.meta.dirname, `../public/models/${file}.glb`)),
    );
    expect(missing).toEqual([]);
});
