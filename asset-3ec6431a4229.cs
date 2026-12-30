using System;
using System.Collections.Generic;
class Check {
    static void Test(bool value){if(!value) throw new Exception("trace failed");}
    public static void Main(){
        double t = 4313.0;
        var trace = new StartupTrace(()=>t);
        trace.Mark("resources.begin");
        var q = new Queue<Action>();
        for (int i=0; i<12; i++) q.Enqueue(()=>t+=1);
        for (int f=0; f<3; f++) {
            if (f>0) t+=12;
            Test(trace.Pump(q,4.0,12)==4);
            trace.Mark("chunk");
        }
        Test(q.Count==0 && trace.Events[0].ms==0 && trace.Events[1].ms==4 && trace.Events[2].ms==20 && trace.Events[3].ms==36);
        Console.WriteLine("12 units x 1 ms / 4 ms budget: 4,20,36 PASS");
        q.Enqueue(()=>t+=9);
        q.Enqueue(()=>t+=1);
        Test(trace.Pump(q,4.0,12)==1 && q.Count==1);
        trace.Mark("overrun");
        Test(trace.Events[4].ms==45);
        Console.WriteLine("single indivisible 9 ms step exceeds 4 ms budget, second step left pending PASS");
        Test(trace.Pump(q,0,4)==0);
        for (int i=0; i<9; i++) q.Enqueue(()=>{});
        Test(trace.Pump(q,4,3)==3 && q.Count==7);
        Test(trace.Pump(q,4,30)==7);
        Console.WriteLine("zero budget and count limit PASS");
    }
}
