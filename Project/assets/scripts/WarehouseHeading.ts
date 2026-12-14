import { Color, Graphics, Label, Node } from 'cc';
import { uiNode, uiText } from './PopupSkin';

// Relative to the grid's left edge: icon 5–43, title from 52,
// and capacity capsule 123–235, measured against the approved crop.
export function warehouseHeading(parent: Node, left: number, y: number, kind: 'warehouse' | 'backpack') {
    const chest = kind === 'warehouse';
    const name = chest ? '仓库' : '背包';
    const g = uiNode(chest ? 'WarehouseChestIcon' : 'WarehouseBagIcon', parent, left + 24, y, 38, 34).addComponent(Graphics);
    const paint = (hex: string) => { g.fillColor = new Color().fromHEX(hex); g.fill(); };
    const edge = (hex: string, w: number) => { g.strokeColor = new Color().fromHEX(hex); g.lineWidth = w; g.stroke(); };
    const box = (x: number, y0: number, w: number, h: number, r: number, hex: string) => {
        g.roundRect(x, y0, w, h, r); paint(hex);
    };
    if (chest) {
        box(-18.6, -16.6, 37.2, 27, 4.1, '#5e331c');
        box(-17, -15, 34, 23, 2.8, '#dc9c52');
        box(-14.4, -13.4, 28.8, 17.5, 1.7, '#a65b2f');
        box(-13.5, -11.8, 27, 11, 1.7, '#bb713b');
        g.moveTo(-19, 2); g.lineTo(-16.3, 12.6);
        g.quadraticCurveTo(-15.2, 16.4, -11.6, 16.4); g.lineTo(11.6, 16.4);
        g.quadraticCurveTo(15.2, 16.4, 16.3, 12.6); g.lineTo(19, 2);
        g.quadraticCurveTo(18.9,-.1,16.6,-.1);g.lineTo(-16.6,-.1);
        g.quadraticCurveTo(-18.9,-.1,-19,2); g.close(); paint('#63381f');
        g.moveTo(-17.1, 2); g.lineTo(-14.4, 12.5);
        g.quadraticCurveTo(-13.6,14.7,-11.5,14.7);g.lineTo(11.5,14.7);
        g.quadraticCurveTo(13.6,14.7,14.4,12.5);g.lineTo(17.1,2);g.close();paint('#efb570');
        g.moveTo(-9.9,12.8);g.lineTo(9.9,12.8);g.lineTo(12.6,4.3);g.lineTo(-12.6,4.3);g.close();paint('#bd7940');
        g.moveTo(-14.4,4.6);g.lineTo(-12,12.8);g.moveTo(14.4,4.6);g.lineTo(12,12.8);edge('#ffdb9e',1.6);
        box(-4.6,-5.5,9.2,9.5,2.9,'#6c3e21');
        box(-3.1,-3.9,6.2,7,2.4,'#ffd382');
        g.circle(0,-.7,1.15);paint('#8f5229');
    } else {
        const bag = () => {
            g.moveTo(-4.7,5);g.bezierCurveTo(-16,3,-21,-11,-15.1,-14.6);
            g.bezierCurveTo(-8,-19,7,-18.2,14.7,-14.5);g.bezierCurveTo(21,-10.2,16,3,4.7,5);
            g.lineTo(8.8,11.8);g.quadraticCurveTo(10.3,16,5.6,14.9);g.lineTo(2,13);
            g.lineTo(-1.7,15.9);g.lineTo(-5.4,13);g.quadraticCurveTo(-10.3,15,-8.8,11.5);g.close();
        };
        bag();paint('#b97c49');bag();edge('#633b22',1.8);
        g.moveTo(-14,-10);g.bezierCurveTo(-12,-1,-5,2,3.2,2.4);
        g.bezierCurveTo(-5.8,-1,-8.4,-7.6,-5.8,-13);g.quadraticCurveTo(-11,-13,-14,-10);g.close();paint('#daa16a');
        g.moveTo(-6.1,6);g.quadraticCurveTo(0,2.9,6,6);edge('#734726',2.7);
        g.moveTo(0,4.5);g.quadraticCurveTo(5,2.8,6.3,.1);edge('#875533',1.25);
    }
    const title = uiText(name+'Title', parent, name, left+89, y, 32, 74, new Color(76,36,15),true);
    title.horizontalAlign = Label.HorizontalAlign.LEFT;
    title.enableWrapText = false;
}

export function warehouseCapacityHeading(parent: Node, left: number, y: number, value: string, name = 'WarehouseCapacity') {
    const pill = uiNode(name, parent, left + 179, y, 112, 35).addComponent(Graphics);
    pill.fillColor = new Color(118,65,34);
    pill.roundRect(-56,-17.5,112,35,17.5);
    pill.fill();
    const label = uiText('CapacityText', pill.node, value, 0, 0, 25, 105, new Color(255,237,215));
    label.enableWrapText = false;
    return label;
}
