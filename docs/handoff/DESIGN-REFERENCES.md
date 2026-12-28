# 学习工作台设计参考

> 2026-12-28 · [手写界面更新](../specs/002-first-release.md#手写原稿优先)。练习、批注与笔记统一使用纯色无网格纸面，保留原笔迹。圈选栏不放转换、识别或整理入口。手机等比查看原稿。概念图保留为布局参考。

## 讲练分读 v3

布局沿用下图，实际字号按[十二英寸竖屏设计](../product/math-workbook.md#竖屏字号缩放与交卷批注)。正文、例题、选项统一收小，四个选项竖排，只有 A、B、C、D 加方框，答案文字也可点按。顶部显示当前倍率，窄屏从「…」调整。交卷前后共用一份可写批注，重开自动显示。有笔迹时在加纸按钮旁显示「清除批注」。

[讲解页](../../private/design/book-v3/lesson.png) · [练习页](../../private/design/book-v3/practice.png) · [设计描述](../../private/design/book-v3/prompts.md)。仅以原创描述生成两次，未上传书页和笔迹。顶部页签切换，讲解只排概念和例题。练习连续多题，题目之间无可见线条，留白与题面至页边均可写。图中蓝色笔迹仅示意，公式和曲线按实际数学内容排版。

## 辅导书与首页 v2（历史参考）

首章试用以最新反馈为准。下图中的题间虚线、手柄和拖动提示全部隐藏，保留连续白纸和自动加纸。

[首页](../../private/design/book-v2/today.png) · [横屏讲练](../../private/design/book-v2/landscape.png) · [竖屏书写](../../private/design/book-v2/portrait.png) · [生图提示词](../../private/design/book-v2/prompts.md)。内置生图共三次，全为原创文字描述。图中的公式、题号、笔迹与日期仅示意，产品使用实际内容。开卷与独立复测分开，行为以[规格 002](../specs/002-first-release.md#平板书写与讲练顺序)为准。

清华大学出版社公开样章，下载验证后只查看版面，不入库、不随应用分发。下列页码为 PDF 页序。

- [极限的概念和求法](https://www.tup.com.cn/upload/books/yz/056684-01.pdf)第 1、5 页，知识要点、方法归纳、题型、例题推导与解后提示。
- [函数、极限与连续](https://www.tup.com.cn/upload/books/yz/063725-01.pdf)第 1、5 页，章节提纲与连续编号的紧凑习题。
- [极限专题](https://www.tup.com.cn/upload/books/yz/111936-01.pdf)第 2、5 页，真题与知识梳理、分栏题间空白。平板保留单栏，避免手写空间不足。
- [定积分专题](https://www.tup.com.cn/upload/books/yz/111949-01.pdf)第 2、5 页，方法、例题与紧邻推导的页边提示。

## 早期概念稿

共 16 张概念图，按学科和学习方式选看。原图保存在本地 Git 忽略目录。图中的题目、公式、文字和高亮可能存在生成错误，不能直接用作教学内容或产品验收依据。

| 学科 | 练习 | 教材 · 横屏 / 竖屏 | AI 授课 · 横屏 / 竖屏 |
| --- | --- | --- | --- |
| 数学 | [极限演算](../../private/handoff/references/ui/math-practice.png) | [函数极限](../../private/handoff/references/ui/math-textbook-wide.png) / [图旁伴读](../../private/handoff/references/ui/math-textbook-portrait.png) | [改变一点](../../private/handoff/references/ui/math-lesson-wide.png) / [滑块与预测](../../private/handoff/references/ui/math-lesson-portrait.png) |
| 英语 | [阅读证据](../../private/handoff/references/ui/english-practice.png) | [精读与批注](../../private/handoff/references/ui/english-textbook-wide.png) / [选段伴读](../../private/handoff/references/ui/english-textbook-portrait.png) | [听出转折](../../private/handoff/references/ui/english-lesson-wide.png) / [重听和判断](../../private/handoff/references/ui/english-lesson-portrait.png) |
| 计算机 | [中序遍历](../../private/handoff/references/ui/cs-practice-step.png)、[访问预测](../../private/handoff/references/ui/cs-practice-predict.png) | [栈与操作表](../../private/handoff/references/ui/cs-textbook-wide.png) / [手写标注](../../private/handoff/references/ui/cs-textbook-portrait.png) | [入栈出栈](../../private/handoff/references/ui/cs-lesson-wide.png) / [暂停预测](../../private/handoff/references/ui/cs-lesson-portrait.png) |

1A 数学样课采用教材图的章节目录与连续正文，首节配可操作的函数图，读者能改变单点函数值并观察极限。窄屏把目录移到顶部。讲义与随堂练习之间可往返。题面、提示与解法共用公式排版。手指在纸上移动视野，笔尖书写，不显示输入设备开关。实际交互见[讲练顺序](../specs/002-first-release.md#平板书写与讲练顺序)。

练习有四张横向参考。教材和授课各有三个学科的横、竖参考。竖屏练习尚缺独立设计稿。

## 「今日」首页 v1 · 待评审

在上述 16 张交接图之外，新增[桌面稿](../../private/design/today/desktop-v1.png)、[竖屏平板稿](../../private/design/today/tablet-portrait-v1.png)和[生成提示词](../../private/design/today/prompts-v1.md)。文件保存在本地忽略目录。

[建议模式已确认](PRODUCT-DECISIONS.md)。两张图展示加入前的状态。英语阅读是正在进行的同一项任务，顶部提供续学入口。函数极限来自到期复习，英语长难句是可选的 AI 建议。本稿试用续学优先的布局，首页排序尚未定稿。

## 纸质试卷仿真 v2 · 待评审

已确认模考保留纸质试卷的版式和阅读顺序。[竖屏单页](../../private/design/exams/paper-portrait-v2.png)和[横屏双页](../../private/design/exams/paper-wide-v2.png)展示同一份原创英语示例卷。两图和[生成提示词](../../private/design/exams/prompts-v2.md)保存在本地忽略目录。已确认支持点选与手写圈选、左右翻页与连续滚动。工具栏位置、圈选识别细节及各设备默认视图待验证。参见[考试与模拟训练](../product/exams.md)。

旧版 [v1](../../private/design/exams/desktop-v1.png) 的左文右题、单题卡片和按钮选项已明确弃用，不作为模考设计依据。

## 手机背词 v1

保留[回忆页](../../private/design/vocabulary/recall-v1.png)、[语境提示页](../../private/design/vocabulary/context-v1.png)及[生成提示词](../../private/design/vocabulary/prompts-v1.md)。[旧版核对稿](../../private/design/vocabulary/meaning-v1.png)沿用回忆卡布局，已弃用。

## 单词详情 v2

**布局已确认，开发时将图中的「核对释义」改为「单词详情」。** [手机稿](../../private/design/vocabulary/meaning-v2.png)与[原始生成提示词](../../private/design/vocabulary/prompts-v2.md)展示从「认识」进入的分支。图中的「记错了」只用于更正先前的「认识」。从语境提示页进入时只保留「下一个」。当前词义优先，其他义项可分别展开查看例句。正式内容另行核验音标与释义。详见[单词详情](../product/english.md#单词详情)。

## 从效果图提炼的设计建议

- **整体风格**沿用纸白、暖灰和低饱和中性色，参考原型的主题变量。顶部导航、浅边界、足够的阅读留白。AI 提示与个人笔记高亮应有不同标识，颜色之外还要有文字或图标。
- **桌面与横屏**按任务分配主区和辅区。数学给稿纸最大面积，英语保留原文与题目对照，计算机保持图和操作状态同步。教材目录可收起，授课保留暂停、回退、预测、提问和继续。
- **竖屏平板**以单列材料或画布为主，辅导用可收起的底部面板，工具条不遮挡笔尖。旋转或软键盘弹起后，恢复锚点、笔迹、选区、音频进度与未提交答案。切换方式不能提前暴露解析。
- **无障碍与降级**需要考虑加载、空白、可用、失败、离线、权限受限六种状态，以及浅深色、键盘焦点、触控、防误触与屏幕阅读。按钮写清动作和后果，尤其要区分「打开辅导」与「领取提示」。
- **未验证项**包括真机笔尖延迟、手掌误触、跨方向回放、分屏与恢复。模拟器结果单列，不能凭概念图或浏览器缩放宣称真机零漂移。

## 回看评审时

按问题查阅[第一轮架构质疑](../../private/handoff/references/reviews/gemini-01.txt)、[第二轮领域与权限修订](../../private/handoff/references/reviews/gemini-02.txt)、[第三轮收敛评审](../../private/handoff/references/reviews/gemini-03.txt)。评审原文中的旧项目路径与操作建议仅供追溯。最终决定以[宪章](../CHARTER.md)和维护者后续确认为准。
