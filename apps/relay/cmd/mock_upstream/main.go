package main
import ("log";"net/http";"os";"puregamma/relay/internal/app")
func main(){ p:=os.Getenv("PROFILE"); if p==""{p="fast-cache"}; addr:=os.Getenv("ADDR"); if addr==""{addr=":9001"}; log.Fatal(http.ListenAndServe(addr,app.MockUpstream(p))) }
