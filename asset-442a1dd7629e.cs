using UnityEngine;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEditor.SceneManagement;
public static class BuildStudy
{
    public static void Go(){
        Bench.CheckEcb();
        var scene=EditorSceneManager.NewScene(NewSceneSetup.EmptyScene,NewSceneMode.Single);
        new GameObject("timing").AddComponent<Bench>();
        EditorSceneManager.SaveScene(scene,"Assets/Bench.unity");
        PlayerSettings.companyName="TempStudy";
        PlayerSettings.productName="EcsReadback602f";
        PlayerSettings.SetScriptingBackend(BuildTargetGroup.Standalone,ScriptingImplementation.Mono2x);
        var rep=BuildPipeline.BuildPlayer(new[]{"Assets/Bench.unity"},"../Player/Study.exe",BuildTarget.StandaloneWindows64,BuildOptions.None);
        Debug.Log("STUDY build="+rep.summary.result);
        if(rep.summary.result!=BuildResult.Succeeded)throw new System.Exception("build");
    }
}
