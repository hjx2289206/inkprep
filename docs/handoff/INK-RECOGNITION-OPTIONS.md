# 1A 手写识别选型建议

> 2026-12-28 · 以下为历史记录。[最新范围](../specs/002-first-release.md#手写原稿优先)已移除首版全部七类手写转换，取消 1B。原转换和识别要求不再用于首版验收。

**提案，未选定引擎。** [MinerU 内网试验](MINERU-DIAGNOSTIC.md)已完成，合成选区中有图片引用和空白结果。 遵循[规格 002 用例 21、23–25](../specs/002-first-release.md)与[外发约定](../DOMAIN-CONTRACT.md#数学笔记与外发)。试验当时的版本支持圈选、手动录入、编辑、移动、撤销与模拟接口。

## 学生怎样使用

- 学生写下「令 t = 3x」和一个分式。可以圈文字转成可编辑的中英文，也可以圈分式得到 LaTeX 和排版预览。分开选中时保留两块在原稿上的次序。整段混写是额外要检验的场景。
- 停笔不触发识别。仅在学生选择转换、看过选区且授权后发送。原稿保留，转写可改。导师核对另行授权，只发送学生确认的步骤文字。独立复测期间保持现有限制。
- 禁用求解和自动补全推导。若学生漏了系数，转写须保留遗漏。识别不清、引擎不可用或超时，保留笔迹并提供手动输入。不得自动切换到云端。

## 候选方案

| 候选 | 适合验证的部分 | 待验证的限制 |
| --- | --- | --- |
| [MyScript iink](https://developer.myscript.com/docs/cloud/3.1/rest/architecture/) | 直接传圈选的笔画坐标。验证[中英文混写](https://developer.myscript.com/docs/concepts/fundamentals/ink-interpretation/content-types/)和数学 LaTeX 输出，关掉求解器 | 云端需授权和应用凭据。[开发试用 2,000 次](https://developer.myscript.com/pricing/)仅适用于测试，实际余额未知，部署另议 |
| 本机 [PP-OCRv5](https://paddlepaddle.github.io/PaddleX/latest/en/pipeline_usage/tutorials/ocr_pipelines/PP-StructureV3.html) 和 [PP-FormulaNet](https://paddlepaddle.github.io/PaddleX/latest/en/pipeline_usage/tutorials/ocr_pipelines/formula_recognition.html) | 只将选区渲染成图片，分文字和公式识别。可在自己的服务器上验证 | 会失去笔顺信息，需实测硬件占用、耗时与潦草手写表现 |
| [Mathpix Strokes](https://docs.mathpix.com/reference/post-v3-strokes) | 若多行推导或文字夹公式表现不足，再用同一选区比较坐标输入和混排输出 | 另行确认数据外发及费用，不能作为自动回退 |

## 建议的首次小样

先准备 12 个原创测试选区，4 个中英文、4 个公式、4 个混写。含上下标、根号范围、分母边界、极限箭头和故意漏系数。对照原稿分别记录文字错漏、数学结构、混写顺序、改动次数、耗时和费用。合成样本只能验证流程，真实书写质量另需获准的平板样本。

优先验证笔画直传路线，若要求笔迹留在私有环境，先验证本机路线。未获批准前不运行引擎。启动时再明确实际样本、接收方、最大发送次数和费用。
