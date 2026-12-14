// Browser-side checks, run through the in-app browser CDP capability on the isolated QA origin.
// The fixture changes renderer data only and restores it in finally; it never grants equipment.
(() => {
    const u = __project.ui, g = u.grid, t = n => n.getComponent('cc.UITransform');
    const assert = (value, message) => { if (!value) throw new Error(message); };
    const close = (a, b) => Math.abs(a - b) < .001;
    const width = t(g.root).width, tabs = u.tabs.map(n => ({x: n.position.x, width: t(n).width}));
    assert(g.columns === 5, 'Exactly five inventory columns');
    assert(width > 900, 'Use available paper width, not the legacy 616 width');
    assert(close(tabs[0].x - tabs[0].width / 2, -width / 2), 'Category left alignment');
    assert(close(tabs[4].x + tabs[4].width / 2, width / 2), 'Category right alignment');
    assert(tabs.every(v => close(v.width, tabs[0].width)), 'Equal category widths');
    assert(close(u.preview.body.scale.x, .58), 'Preserve live character scale');
    assert(u.preview.root.children.filter(n => n.name === 'Shadow').length === 1, 'One shadow');
    const worn = u.worn.map(v => ({slot: v.slot, x: v.cell.root.position.x, y: v.cell.root.position.y, size: v.cell.size}));
    assert(worn.length === 8 && worn.every(v => v.size === 124), 'Preserve eight worn cells');
    assert(!u.equipmentPage.children.some(n => /Backdrop|Courtyard/.test(n.name)), 'Plain character background');
    const items = g.items, offset = g.getOffset(), selected = g.selectedId;
    const height = t(g.root).height, centerY = g.root.position.y, rows = [];
    try {
        const fixture = __project.store.items;
        assert(fixture.length === 63, 'Actual catalog renderer fixture');
        for (const testWidth of [616, 760, width, 1200]) {
            g.layout(centerY, height, testWidth);
            g.setItems(fixture);
            assert(g.columns === 5, 'No width-dependent column count');
            assert(close(t(g.content).width, testWidth), 'Content and viewport widths agree');
            for (const requested of [0, 126, 630, 100000]) {
                g.setOffset(requested);
                const cells = g.cells.filter(c => c.root.active), actualOffset = g.getOffset();
                const start = Math.max(0, Math.floor(actualOffset / 126) - 1) * 5;
                assert(cells[0].item.id === fixture[start].id, 'Scroll reuse begins at expected item');
                cells.forEach((c, i) => {
                    const index = start + i, x = c.root.position.x, y = c.root.position.y;
                    assert(c.item.id === fixture[index].id, 'No skipped, duplicated or stale items');
                    assert(close(x, -testWidth / 2 + 56 + (index % 5) * (testWidth - 112) / 4), 'Five justified columns');
                    assert(close(y, -56 - Math.floor(index / 5) * 126), 'Expected row position');
                    assert(x - 56 >= -testWidth / 2 - .001 && x + 56 <= testWidth / 2 + .001, 'Cell stays in mask');
                });
                if (requested === 100000) assert(cells.at(-1).item.id === fixture.at(-1).id, 'Last catalog item reachable');
                rows.push({width: testWidth, requested, offset: actualOffset, first: cells[0].item.id, last: cells.at(-1).item.id, count: cells.length});
            }
        }
        g.setItems([]);
        assert(!g.cells.some(c => c.root.active), 'Empty category hides reused cells');
    } finally {
        g.layout(centerY, height, width);
        g.setItems(items, offset);
        g.setSelected(selected);
    }
    return {passed: true, columns: 5, width, tabs, worn, scrollChecks: rows, catalogFixtureOnly: true};
})()
