红蛇自然化修订

内置 image_gen 编辑1次，未使用单独计费AI API。
head-edit-target.png：修改前头部参考；head-generated.png：原始生成结果；prompt-head.txt：完整提示词。
RedSnakeCompact.png / RedSnakeCompactPixels.skel / .atlas：最终运行源文件；registration.json：接入登记。
保留原版紧凑盘身和新红色菱纹；去除鼓腮笑脸，改自然闭口；头部刚性跟随颈端，修正游动时面部拉伸。
主体180×185，场景公共密度不变。五动作有效，原walk/attack/hurt/die二进制动作保留。
idle/run仅为清除脸部形变按60fps重采样，其他身体控制保持。
透明alpha原样保留，身体不透明颜色保持；浏览器画布导出半透明边缘的RGB最多1/255量化变化。
工具：Project/tools/red-snake-natural.cjs、red-snake-natural-install.py、red-snake-natural-verify.py。
报告：Project/reports/red-snake-natural-20261104/summary.json。
