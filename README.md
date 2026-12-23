# PaperMind 科研智读

本项目为浙江树人学院《人工智能及其应用》研究生课程期末大作业

## Windows 快速开始

使用 64 位 Python 3.11。双击「启动.cmd」，首次缺少依赖时会在 .venv 中安装 requirements.txt，需要联网。保持窗口运行，访问 http://127.0.0.1:18236 。结束用 Ctrl+C。只在本机使用，不要公开此端口。手动方式为 python -m pip install -r requirements.txt 后执行 python -X utf8 app.py 。

默认使用 DeepSeek 的 deepseek-flash，按 https://api-docs.deepseek.com/api/create-chat-completion/ 调用。双击「更新密钥.cmd」会更新 Windows 用户环境变量 DEEPSEEK_API_KEY，重启应用生效。用户变量可被当前用户的其他程序读取。界面只显示是否加载，不验证余额。可同时设置 PAPER_BASE、PAPER_MODEL、PAPER_KEY 改用兼容的 HTTPS 服务，BASE 末尾不要加 /chat/completions。不要把密钥写进源码。

## 演示顺序

1. 导入可提取文字的 PDF，单篇不超过 40 MB 和 300 页。相同文件自动去重。左栏按标题筛选，中间可翻页、缩放或打开原 PDF。扫描件先自行 OCR。
2. 选择 OCTOPUS，在「查原文」搜 Verification，点击片段跳转。此操作不调用模型。
3. 「问答」输入“Table 3 中 OCTOPUS 在 WebVid 的 k=1 分数是多少？去掉 Verification 后是多少？” 点击发送。核对引用和原文表格。已有历史记录可回放，回放不调用 API，不等于现场生成。
4. 「精读」选择问题后发送。再导入另一篇授权论文，在「对比」勾选另一篇，确认是否适合发送给模型。点击证据编号回到对应论文。每次是独立任务，历史不会自动进入上下文。
5. 点击「检索评测」查看结果。展示命中率、MRR@5 和预热后单题检索毫秒数。

## 技术与隐私

app.py 是 Flask 本地服务，static/ 提供浏览器界面。engine.py 用 PyMuPDF 逐页提取文本，每段最多 1050 字符，重叠 200。BM25 默认检索，备选方案用字符 3–4 元 TF-IDF 余弦相似度和 BM25 通过 RRF 融合。不是神经向量检索。索引按需在内存构建，本地保存 PDF 和解析文字。
三个角色串行调用同一模型。检索规划产生英文关键词，研读角色根据片段回答，核查角色再检查草稿，可取消核查。程序校验编号范围，不能保证内容完全可靠。复杂表格可能错列，图像不送模型。精读只覆盖选中片段，非全文审阅。
每次生成发送问题、相关片段及核查需要的草稿，正常 2 次，核查开启为 3 次。页面展示总 Token，用量以平台账单为准。不要上传未授权材料。最近 30 条问答及片段、PDF、评测输出保存在 .local/，不会随源码包分发。仅限个人本机运行。

## 复现与测试

导入 Cheng 等的 [OCTOPUS 会议版 PDF](https://media.eventhosts.cc/Conferences/ECCV2026/pdfs/13170.pdf)（19 页，SHA256 前 20 位 83b308e5134f49c4f668）。若文件版本不同，需核对页码并调整 evaluate.py 的 UID。项目根目录执行 python -X utf8 evaluate.py，刷新网页。使用虚拟环境时将 python 换成 .venv\Scripts\python.exe 。输出 .local/results.json 包含逐题命中页、排名和耗时。执行 python -X utf8 test_system.py 测试去重、坏文件、检索、模拟模型调用及来源检查，不扣费。

cases.json 是待本人核验的题集草案。23 条有单个目标 PDF 页码，含跨语言及表格题。另有 3 道无答案题以 null 标注，留作人工核验拒答，未计入检索指标。对前五个片段，出现指定页即命中，首个正确排名的倒数取平均得 MRR@5，未命中计零。单篇、小样本、有部分原文词汇重合，不能外推模型问答准确率。当前默认方法依据本题集选择，正式泛化评估需另备独立题集。

可检查失败例。Table 2 的 FashionIQ 类别题两组均遗漏第 11 页，Table 1 的测试集问题仅融合组漏掉第 10 页。检查明细中是否为正文交叉引用挤占表题位置。后续可单独索引表题，比较表号精确匹配的影响。


