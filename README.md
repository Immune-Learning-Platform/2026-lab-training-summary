# 2026年度研究生实验技能培训总结

面向实验室成员公开查阅的静态网页，包含四个板块：培训内容、学生培训档案、培训照片、培训签到表。

访问地址：https://immune-learning-platform.github.io/2026-lab-training-summary/

- 页面为纯 HTML/CSS/JavaScript，PDF 阅读器（PDF.js）随项目存放，不依赖外部 CDN。
- `materials/` 为原始资料的逐字节副本；PDF 使用 Git LFS 存储，由 GitHub Actions 在构建时检出并打包为 Pages 站点。
- 网页内容含学生姓名、试卷、实验记录、签到签名与培训照片。资料负责人已确认可公开查阅；如后续需要限制访问范围，请改为受控部署。
- 不统计成绩、不分析出勤；未找到的材料在页面中标记为“暂无资料”。

本地重新生成页面数据：参见原项目 `training-archive-2026/scripts/build.py`（不随本站发布）。
