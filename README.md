# Activate 我的车库

纯前端赛车车库，使用 HTML、CSS、原生 JavaScript 与本地图片。

## 功能

- 赛车滑动展示、车辆等级和五维属性雷达图
- 车辆入库、出库与属性管理
- 多选修图风格与提示词复制
- 本机图片处理和离线缓存
- Activate 快捷指令入口

## 部署与更新

GitHub Pages 使用 main 分支根目录发布。直接编辑并提交根目录网页文件与素材即可更新网站。修改页面或脚本后同步递增 sw.js 缓存版本，更新带版本号的资源引用及预缓存列表。

index.html 是车库首页。intake-styles.html 是入库直达页面，与首页内容一致，body 增加 data-start-panel="intake"。

garage.js 负责赛车展示和雷达图，intake.js 负责管理流程，intake.css 为样式。studio.js 与 studio-outline.js 负责本地图片处理。sw.js 负责离线缓存。

车辆图片使用 IndexedDB garage-vehicles v2。属性使用 localStorage garage-attributes-v1 前缀。数据保存在访问者当前浏览器，换域名后不会自动迁移。当前没有云端同步或备份。

平跑极速、氮气范围为 0–300，加速、操控、稳定范围为 0–100。雷达图按各项满分归一化。

Activate 按钮调用同名 iOS 快捷指令，需要使用者自行配置快捷指令。

素材仅用于个人车库展示，相关角色、赛车设计及商标权利归相应权利人。
