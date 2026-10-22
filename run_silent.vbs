Set oShell = CreateObject("WScript.Shell")
oShell.CurrentDirectory = "D:\Documents\Programming\Languages\Python\Automation\socoteco"
oShell.Run "cmd.exe /c run_scraper.bat", 0, False
