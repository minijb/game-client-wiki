using System;
using System.Collections;
using UnityEngine;
using UnityEngine.SceneManagement;

public static class UnityGlue
{
    public static StartupTrace BeginBusiness()
    {
        return new StartupTrace(() => Time.realtimeSinceStartupAsDouble * 1000.0);
    }

    // Invoked from Start or later. Only use if releasing after the wait is safe.
    public static IEnumerator ShowThenActivate(string name, Func<bool> transitionDone,
                                                StartupTrace trace)
    {
        trace.Mark("scene.request");
        var op = SceneManager.LoadSceneAsync(name);
        op.allowSceneActivation = false;
        try
        {
            while (op.progress < 0.9f) yield return null;
            trace.Mark("scene.waiting");
            double deadline = Time.realtimeSinceStartupAsDouble + 2.0;
            while (!transitionDone() && Time.realtimeSinceStartupAsDouble < deadline)
                yield return null;
        }
        finally
        {
            op.allowSceneActivation = true;
        }
        yield return op;
        trace.Mark("scene.activated");
    }
}
