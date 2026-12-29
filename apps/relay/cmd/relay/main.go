package main

import ("log"; "net/http"; "os"; "puregamma/relay/internal/app"; "puregamma/relay/internal/billing"; "time")
func main(){
 a:=app.New()
 go func(){ for{ time.Sleep(time.Minute); billing.Reap(a.S); a.PurgeBatches() } }()
 addr:=os.Getenv("ADDR"); if addr==""{addr=":8080"}
 log.Println("relay listening",addr); log.Fatal(http.ListenAndServe(addr,a.Handler()))
}
