using System.Collections.Generic;
using RestSharp.Deserializers;

namespace DisqusFinderCore.Entities
{
    public class DisqusPostResponse
    {
        [DeserializeAs(Name = "cursor")] public DisqusCursor Cursor { get; set; }
        [DeserializeAs(Name = "response")] public IEnumerable<DisqusComment> Comments { get; set; }
        [DeserializeAs(Name = "code")] public int Code { get; set; }
    }
}