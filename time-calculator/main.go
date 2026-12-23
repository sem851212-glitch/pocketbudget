//go:build windows

// 방송용 시간 계산기 실행 파일. index.html을 담고 있다가 Edge(없으면 Chrome)의 앱 창으로 연다.
//
// 빌드(어느 OS에서나):
//
//	go run github.com/tc-hib/go-winres@v0.3.3 make --arch amd64
//	GOOS=windows GOARCH=amd64 go build -trimpath -ldflags "-s -w -H windowsgui" -o 방송용_시간계산기.exe .
package main

import (
	"bytes"
	_ "embed"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"

	"golang.org/x/sys/windows"
	"golang.org/x/sys/windows/registry"
)

//go:embed index.html
var page []byte

const title = "방송용 시간 계산기"

func main() {
	if err := run(); err != nil {
		t, _ := windows.UTF16PtrFromString(title)
		m, _ := windows.UTF16PtrFromString("계산기를 열지 못했습니다.\n\n" + err.Error())
		windows.MessageBox(0, m, t, windows.MB_ICONERROR)
		os.Exit(1)
	}
}

func run() error {
	base, err := os.UserCacheDir() // %LocalAppData%
	if err != nil {
		return err
	}
	dir := filepath.Join(base, "BroadcastTimeCalculator")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return err
	}
	file := filepath.Join(dir, "index.html")
	if old, err := os.ReadFile(file); err != nil || !bytes.Equal(old, page) {
		if err := os.WriteFile(file, page, 0o644); err != nil {
			return err
		}
	}
	link := (&url.URL{Scheme: "file", Path: "/" + filepath.ToSlash(file)}).String()
	for _, b := range browsers() {
		// 전용 프로필을 써서 평소 쓰는 브라우저의 기록·확장 프로그램과 섞이지 않게 한다.
		cmd := exec.Command(b, "--app="+link, "--user-data-dir="+filepath.Join(dir, "profile"),
			"--window-size=1300,780", "--no-first-run", "--no-default-browser-check")
		if cmd.Start() == nil {
			return nil
		}
	}
	verb, _ := windows.UTF16PtrFromString("open")
	target, err := windows.UTF16PtrFromString(file)
	if err != nil {
		return err
	}
	return windows.ShellExecute(0, verb, target, nil, nil, windows.SW_SHOWNORMAL)
}

func browsers() (found []string) {
	for _, b := range []struct{ exe, sub string }{
		{"msedge.exe", `Microsoft\Edge\Application`},
		{"chrome.exe", `Google\Chrome\Application`},
	} {
		var paths []string
		for _, root := range []registry.Key{registry.CURRENT_USER, registry.LOCAL_MACHINE} {
			k, err := registry.OpenKey(root, `SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\`+b.exe, registry.QUERY_VALUE)
			if err != nil {
				continue
			}
			if p, _, err := k.GetStringValue(""); err == nil {
				paths = append(paths, p)
			}
			k.Close()
		}
		for _, env := range []string{"ProgramFiles(x86)", "ProgramFiles", "LocalAppData"} {
			if d := os.Getenv(env); d != "" {
				paths = append(paths, filepath.Join(d, b.sub, b.exe))
			}
		}
		for _, p := range paths {
			if st, err := os.Stat(p); err == nil && !st.IsDir() {
				found = append(found, p)
				break
			}
		}
	}
	return found
}
