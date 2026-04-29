from rich.console import Console
from rich.theme import Theme
from rich.panel import Panel
from rich.progress import Progress, SpinnerColumn, TextColumn, BarColumn, TaskProgressColumn
import datetime

custom_theme = Theme({
    "info": "cyan",
    "warning": "yellow",
    "error": "bold red",
    "success": "bold green",
    "step": "bold magenta",
    "highlight": "bold blue"
})

console = Console(theme=custom_theme)

class AIEvaluatorLogger:
    @staticmethod
    def info(message):
        console.print(f"[info][{datetime.datetime.now().strftime('%H:%M:%S')}] INFO:[/info] {message}")

    @staticmethod
    def success(message):
        console.print(f"[success]✅ [{datetime.datetime.now().strftime('%H:%M:%S')}] SUCCESS:[/success] {message}")

    @staticmethod
    def step(title, description=""):
        panel = Panel(
            f"[highlight]{description}[/highlight]",
            title=f"[step]🚀 {title}[/step]",
            border_style="magenta",
            expand=False
        )
        console.print(panel)

    @staticmethod
    def error(message):
        console.print(f"[error]❌ [{datetime.datetime.now().strftime('%H:%M:%S')}] ERROR:[/error] {message}")

    @staticmethod
    def progress():
        return Progress(
            SpinnerColumn(),
            TextColumn("[progress.description]{task.description}"),
            BarColumn(bar_width=40),
            TaskProgressColumn(),
            console=console,
            transient=True
        )

logger = AIEvaluatorLogger()
