using RestSharp.Deserializers;

namespace DisqusFinderCore.Entities
{
    public class DisqusPostDetailsRepsonse
    {
        [DeserializeAs(Name = "response")] public DisqusPostDetails Details { get; set; }
        [DeserializeAs(Name = "code")] public int Code { get; set; }
    }
}