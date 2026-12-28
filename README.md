# InkPrep

自学用的数学练习和手写笔记。当前为 [1A 试用版本](docs/handoff/1A-STATUS.md)，验收范围见[规格 002](docs/specs/002-first-release.md)。样课包含五节原创极限讲义和六道练习题。英语阅读尚未开始。

## 在本机体验

准备 Node.js 24 或 25、pnpm 10.33 和 PostgreSQL 18。以下命令用于 macOS 或 Linux。在仓库根目录运行，确保能找到 pg_ctl、psql、createdb、initdb。

```sh
pnpm install --frozen-lockfile
pnpm trial
```

打开 [InkPrep 本机体验](http://127.0.0.1:3420/)。这个入口使用独立的体验库和本机回环地址，关闭所有外部模型。可先点「体验样课」。如需第二天继续学，先注册账号。体验记录在刷新或关闭后清除。

- 在「今日」点「开始学习」，用滑块观察左右两侧的函数值，读完例题再点「练一道题」。章节里也可以直接选题。
- 用笔尖或鼠标演算，手指滚动纸面或平移画布。点「辅导」再点「看提示」。提交后可以回看交卷原稿并另作订正。错题和用过帮助的题最早在 24 小时后独立复测。
- 第 3 题和第 5 题写完直接交卷。想核对时，用「圈选」选取作答区的一步，点「检查这一步」，对照原笔迹录入推导。可以只核对正误，也可以查看具体纠错。
- 选择题点选答案后，打开「题面批注」就能直接圈画选项。打开「连续书写」可在相邻题上写字。空白不够可以点「增加空白」或拖动虚线，自动扩展可以关闭。
- 圈选笔迹后可以拖动、复制、移除或撤销。打开笔记或交卷原稿直接看手写。需要打字时，可单独用「插入文字」或「插入公式」。
- 在「资料库」可以先建笔记本，也能直接新建笔记页。练习时圈选笔迹，点「摘录到笔记」就能另存一份。复测期间会隐藏关联的摘录。手机可从「学习」进入「资料库与笔记」，双指缩放查看整页。

## 平板临时体验

保留上面的本机服务，在同一台电脑的另一个终端运行以下命令。将 `<电脑的局域网地址>` 替换为当前 Wi-Fi 的 IPv4 地址，只监听该地址。

```sh
PGHOST= INKPREP_PROVIDER=off INKPREP_DB=inkprep_trial_local HOST="<电脑的局域网地址>" PORT=3420 pnpm start
```

平板连接同一可信网络，用浏览器打开 `http://<电脑的局域网地址>:3420/`，点「体验样课」。此入口和本机共用体验库，能连到这台电脑的设备都可访问，HTTP 不加密。只用试用数据，避免输入常用密码。结束后在第二个终端按 Ctrl+C 关闭临时入口。本机入口保持运行。

## 开发与测试

```sh
pnpm db:start
pnpm dev
```

开发服务为 [Vite](http://localhost:5191/)，同时启动本机 API，端口为 3418。编译后也能单独运行 `pnpm start`。测试使用本机 Chrome，端口 3428 需空闲。

```sh
pnpm test
pnpm build
pnpm test:e2e
```

可选的移动 WebKit 测试复用相同的流程。首次将浏览器安装到项目依赖目录，再运行验证。4 项依赖 Chrome 调试协议的测试仍由 `pnpm test:e2e` 执行。

```sh
PLAYWRIGHT_BROWSERS_PATH="$PWD/node_modules/.playwright" pnpm exec playwright install webkit
pnpm test:webkit
```

端到端命令会重新生成前端构建，防止使用过期页面。测试服务单独注入测试时钟与模型替身。日常服务没有改时钟的接口。测试结果和真实模型验证分开记录。

| 用途 | 数据库 |
| --- | --- |
| 开发 | inkprep_dev |
| 本机体验 | inkprep_trial_local |
| 规则与接口测试 | inkprep_test |
| 浏览器流程测试 | inkprep_e2e_test |

`pnpm db:start` 只在本项目 data/pg 建立本机集群，通过 data 下的 Unix 套接字访问，端口号 55481。命令可重复运行。不使用系统已有的数据库集群。停止项目服务后可用 `pnpm db:stop` 停止此集群，数据保留。请勿把 data、private 或环境变量文件提交到仓库。

另有 [Compose 配置](compose.yaml)，环境变量 POSTGRES_PASSWORD 需自行设置。该路径尚未在本机运行验证。正式账号的跨设备使用需要访问同一台服务器。本机体验地址仅供本机，不会发布到外网。

## 交接

从 [HANDOFF.md](HANDOFF.md) 进入。设计和规则以[宪章 1.2](docs/CHARTER.md)、[架构](docs/ARCHITECTURE.md)和[学习记录约定](docs/DOMAIN-CONTRACT.md)为准。旧项目预检、文字导师和手写原稿的实际验证情况见[开发记录](docs/handoff/1A.md)。
